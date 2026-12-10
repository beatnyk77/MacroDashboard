import React, { useState } from 'react';
import { Container, Typography, Box, Button, Grid, TextField, Alert } from '@mui/material';
import { Zap, ShieldCheck, Database, ArrowRight, Lock, BookOpen, KeyRound } from 'lucide-react';
import { m } from 'framer-motion';
import { TrailLink as Link } from '@/components/TrailLink';
import { SEOManager } from '@/components/SEOManager';
import { apiAccessMeta } from '@/lib/seoTemplates';
import { CHART_COLORS, alpha, WHITE_ALPHA } from '@/constants/chartDefaults';
import {
    CheckoutError,
    createOrder,
    loadRazorpayScript,
    openCheckout,
    verifyPayment,
    type IssuedKey,
} from '@/lib/apiCheckout';

type Phase = 'idle' | 'opening' | 'verifying' | 'done' | 'unavailable';

export const APIAccessPage: React.FC = () => {
    const [email, setEmail] = useState('');
    const [phase, setPhase] = useState<Phase>('idle');
    const [error, setError] = useState<string | null>(null);
    const [issued, setIssued] = useState<IssuedKey | null>(null);

    const busy = phase === 'opening' || phase === 'verifying';

    const handleCheckout = async () => {
        setError(null);
        if (!email.includes('@')) {
            setError('Enter the email address the API key should be issued to.');
            return;
        }

        setPhase('opening');
        try {
            const order = await createOrder(email);
            const loaded = await loadRazorpayScript();
            if (!loaded) {
                throw new CheckoutError('checkout_script_missing', 'The payment form could not load. Check your connection and try again.');
            }
            openCheckout({
                order,
                email,
                onSuccess: async (response) => {
                    setPhase('verifying');
                    try {
                        const key = await verifyPayment({ ...response, email });
                        setIssued(key);
                        setPhase('done');
                    } catch (verifyError) {
                        const message =
                            verifyError instanceof CheckoutError
                                ? verifyError.message
                                : 'Payment went through but the key could not be issued. Email api@graphiquestor.com with your payment id.';
                        setError(message);
                        setPhase('idle');
                    }
                },
                onDismiss: () => setPhase('idle'),
            });
        } catch (checkoutError) {
            if (checkoutError instanceof CheckoutError && checkoutError.code === 'checkout_unavailable') {
                setPhase('unavailable');
                return;
            }
            setError(checkoutError instanceof Error ? checkoutError.message : 'Could not start the checkout.');
            setPhase('idle');
        }
    };

    const pricingSchema = {
        "@context": "https://schema.org",
        "@type": "Product",
        "name": "GraphiQuestor Quantum Intelligence API Access",
        "description": "Institutional-grade macro telemetry via REST API. Real-time access to liquidity signals and treasury demand.",
        "offers": {
            "@type": "Offer",
            "url": "https://graphiquestor.com/api-access",
            "priceCurrency": "USD",
            "price": "28.00",
            "priceSpecification": {
                "@type": "UnitPriceSpecification",
                "referenceQuantity": {
                    "@type": "QuantitativeValue",
                    "value": "1",
                    "unitCode": "MON"
                }
            },
            "availability": "https://schema.org/InStock"
        }
    };

    return (
        <div className="min-h-screen pt-24 pb-32">
            <script type="application/ld+json">
                {JSON.stringify(pricingSchema)}
            </script>
            <Container maxWidth="lg" sx={{ py: { xs: 8, md: 15 } }}>
                <SEOManager 
                    title={apiAccessMeta().title}
                    description={apiAccessMeta().description}
                    keywords={['Macro API', 'Institutional Data', 'Quant Finance API', 'Market Intelligence']}
                    canonical="/api-access/"
                />
                <Box sx={{ mb: 10, textAlign: 'center', position: 'relative' }}>
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold uppercase tracking-wider mb-8">
                        <Lock size={14} /> Secure API Terminal
                    </div>
                    <Typography variant="h1" component="h1" sx={{ fontWeight: 700, textTransform: 'uppercase', fontSize: { xs: '2.5rem', md: '5rem' }, letterSpacing: '-0.04em', lineHeight: 0.9, mb: 4 }}>
                        Quantum <span className="text-blue-500">Access</span>
                    </Typography>
                    <Typography component="p" variant="h5" sx={{ color: WHITE_ALPHA.mid, maxWidth: '700px', mx: 'auto', fontWeight: 500, lineHeight: 1.5, fontSize: '1.2rem', textTransform: 'uppercase' }}>
                        Professional-grade macro telemetry delivered via high-frequency REST API.
                    </Typography>
                </Box>

                <Grid container spacing={8} alignItems="center">
                    <Grid item xs={12} md={6}>
                        <div className="space-y-8">
                            {[
                                { icon: Database, title: "Raw Telemetry Feed", desc: "Access the same REST endpoints that power our institutional terminal." },
                                { icon: ShieldCheck, title: "Sovereign Risk Matrix", desc: "Real-time updates on Treasury maturity walls and fiscal stress indices." },
                                { icon: Zap, title: "High-Frequency Signals", desc: "Sub-second updates on global net liquidity and shadow reserve shifts." }
                            ].map((feature, i) => (
                                <m.div
                                    initial={{ opacity: 0, x: -20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: i * 0.1 }}
                                    key={feature.title}
                                    className="flex gap-4"
                                >
                                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400 shrink-0">
                                        <feature.icon size={20} />
                                    </div>
                                    <div>
                                        <h4 className="text-sm font-semibold text-white uppercase tracking-heading mb-1">{feature.title}</h4>
                                        <p className="text-xs text-muted-foreground leading-relaxed font-medium uppercase">{feature.desc}</p>
                                    </div>
                                </m.div>
                            ))}
                        </div>
                    </Grid>

                    <Grid item xs={12} md={6}>
                        <m.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="p-10 rounded-xl border-2 border-blue-500/30 bg-blue-500/[0.03] shadow-[0_0_50px_rgba(59,130,246,0.1)] relative overflow-hidden"
                        >
                            <div className="relative z-10">
                                <h4 className="text-xs font-semibold uppercase tracking-wider text-blue-400 mb-8">Quantum Intelligence API</h4>
                                <div className="flex items-baseline gap-1 mb-2">
                                    <span className="text-6xl font-bold text-white">$28</span>
                                    <span className="text-blue-500 text-sm font-semibold uppercase">/Mo</span>
                                </div>
                                <p className="text-xs font-semibold text-blue-400/60 uppercase tracking-wider mb-10">Standard Professional License</p>

                                <ul className="space-y-4 mb-8">
                                    {[
                                        '10,000 requests per day',
                                        'Full historical data access',
                                        'Institutional Research Archive',
                                        'Priority support desk'
                                    ].map(f => (
                                        <li key={f} className="flex items-center gap-3 text-xs font-semibold text-white uppercase">
                                            <Zap size={14} className="text-blue-500" /> {f}
                                        </li>
                                    ))}
                                </ul>

                                {phase === 'done' && issued ? (
                                    <Box sx={{ mb: 4 }}>
                                        <Alert severity="success" sx={{ mb: 2, fontSize: '0.8rem' }}>
                                            Payment received. Your API key is active until {new Date(issued.expires_at).toLocaleDateString()}.
                                        </Alert>
                                        <Box
                                            component="code"
                                            sx={{
                                                display: 'block',
                                                p: 2,
                                                borderRadius: 2,
                                                bgcolor: 'rgba(0,0,0,0.4)',
                                                border: '1px solid rgba(255,255,255,0.1)',
                                                fontFamily: "'Fira Code', monospace",
                                                fontSize: '0.75rem',
                                                color: '#93c5fd',
                                                wordBreak: 'break-all',
                                                mb: 1.5,
                                            }}
                                        >
                                            {issued.api_key}
                                        </Box>
                                        <Typography sx={{ color: WHITE_ALPHA.dim, fontSize: '0.7rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                                            {issued.warning} Send it as <code>Authorization: Bearer &lt;key&gt;</code> to https://graphiquestor.com/api/v1
                                        </Typography>
                                    </Box>
                                ) : phase === 'unavailable' ? (
                                    <Box sx={{ mb: 4 }}>
                                        <Alert severity="info" sx={{ fontSize: '0.8rem' }}>
                                            Card checkout is being switched on. To subscribe today, email{' '}
                                            <a href="mailto:api@graphiquestor.com?subject=API%20subscription" className="underline">api@graphiquestor.com</a>{' '}
                                            and we will send a payment link and your key.
                                        </Alert>
                                    </Box>
                                ) : (
                                    <Box sx={{ mb: 4 }}>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            type="email"
                                            label="Email for your API key"
                                            value={email}
                                            onChange={(event) => setEmail(event.target.value)}
                                            disabled={busy}
                                            sx={{
                                                mb: 2,
                                                '& .MuiInputBase-root': { bgcolor: 'rgba(0,0,0,0.3)', borderRadius: 2 },
                                                '& .MuiInputLabel-root': { fontSize: '0.8rem' },
                                            }}
                                        />
                                        <Button
                                            variant="contained"
                                            fullWidth
                                            onClick={handleCheckout}
                                            disabled={busy}
                                            sx={{
                                                bgcolor: CHART_COLORS.west,
                                                fontWeight: 700,
                                                py: 2.5,
                                                borderRadius: '1.5rem',
                                                fontSize: '1rem',
                                                boxShadow: `0 20px 40px -10px ${alpha(CHART_COLORS.west, 0.3)}`,
                                                '&:hover': { bgcolor: CHART_COLORS.westDeep }
                                            }}
                                        >
                                            <KeyRound size={16} className="mr-2" />
                                            {phase === 'opening' ? 'Opening secure checkout…' : phase === 'verifying' ? 'Confirming payment…' : 'Get Quantum Access'}
                                            {!busy && <ArrowRight size={18} className="ml-2" />}
                                        </Button>
                                        {error && (
                                            <Alert severity="error" sx={{ mt: 2, fontSize: '0.75rem' }}>
                                                {error}
                                            </Alert>
                                        )}
                                    </Box>
                                )}

                                <p className="mt-6 text-xs text-center text-terminal-dim font-semibold uppercase tracking-wider">
                                    30-Day Money Back Guarantee • Secure Checkout by Razorpay
                                </p>
                            </div>
                        </m.div>
                    </Grid>
                </Grid>

                <Box sx={{ mt: 12, textAlign: 'center' }}>
                    <Link
                        to="/api-docs"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 24px', borderRadius: 12, background: alpha(CHART_COLORS.west, 0.08), border: `1px solid ${alpha(CHART_COLORS.west, 0.2)}`, color: CHART_COLORS.westSoft, textDecoration: 'none', fontWeight: 700, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 16 }}
                    >
                        <BookOpen size={14} /> View Full API Documentation
                    </Link>
                </Box>
                <Box sx={{ mt: 4, textAlign: 'center' }}>
                    <Typography variant="body2" sx={{ color: WHITE_ALPHA.dim, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                        Need higher throughput?{' '}
                        <Button component="a" href="mailto:api@graphiquestor.com?subject=Enterprise%20API%20keys" sx={{ fontWeight: 700, color: 'white', textDecoration: 'underline' }}>
                            Request Enterprise keys
                        </Button>
                    </Typography>
                </Box>
            </Container>
        </div>
    );
};

export default APIAccessPage;
