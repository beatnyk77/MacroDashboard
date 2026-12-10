import React, { Suspense, lazy } from 'react';
import { AuthorPersonSchema, PublisherOrganizationSchema } from '@/config/brandConfig';
import { Box, Container, Typography, Paper, Chip, Button, Divider } from '@mui/material';
import { ArrowLeft, Database, BookOpen, FlaskConical, Activity, Lightbulb, Link2, Zap } from 'lucide-react';
import { TrailLink as Link } from '@/components/TrailLink';
import { useLatestMetric } from '@/hooks/useLatestMetric';
import { getStaleness } from '@/hooks/useStaleness';
import { FreshnessChip } from '@/components/FreshnessChip';
import { METRIC_IDS as MID } from '@/constants/metricIds';
import { SEOManager } from '@/components/SEOManager';
import { MethodsSpokeBanner } from '@/components/seo/MethodsSpokeBanner';
import { RelatedContent } from '@/components/RelatedContent';
import { RelatedMetrics } from '@/components/RelatedMetrics';
import { ChartSkeleton } from '@/components/charts/ChartSkeleton';
import { CHART_COLORS, CHART_FONT_FAMILY, alpha } from '@/constants/chartDefaults';

const EnergyDependencyRatioChart = lazy(() => import('./EnergyDependencyRatioChart').then(m => ({ default: m.EnergyDependencyRatioChart })));

const oilSensData = [
    { oil: '$60', cadIndia: '-1.8%', inrImpact: '-0.5%', rbiRoom: 'High' },
    { oil: '$75', cadIndia: '-2.3%', inrImpact: '-1.2%', rbiRoom: 'High' },
    { oil: '$90', cadIndia: '-2.8%', inrImpact: '-2.1%', rbiRoom: 'Medium' },
    { oil: '$100', cadIndia: '-3.2%', inrImpact: '-3.0%', rbiRoom: 'Low' },
    { oil: '$120', cadIndia: '-4.1%', inrImpact: '-5.5%', rbiRoom: 'Constrained' },
    { oil: '$140', cadIndia: '-5.3%', inrImpact: '-8.2%', rbiRoom: 'Critical' },
];

const faqItems = [
    {
        question: "What is the Energy Dependency Ratio (EDR) and how is it calculated?",
        answer: "The Energy Dependency Ratio (EDR) measures a sovereign's net energy imports as a percentage of total domestic energy consumption: EDR = (Net Energy Imports / Gross Inland Energy Consumption) × 100. For countries like India where crude oil dependency exceeds 85%, EDR quantifies macroeconomic exposure to international energy supply disruptions."
    },
    {
        question: "How do oil price changes transmit to India's Current Account Deficit (CAD)?",
        answer: "Because India imports approximately 88% of its crude petroleum requirements, every sustained $10/barrel increase in Brent crude expands India's annual Current Account Deficit by roughly $14 billion (~0.4%–0.5% of GDP), intensifying imported inflation and INR depreciation pressure."
    },
    {
        question: "How do institutional investors apply the Energy Dependency Ratio in sovereign risk models?",
        answer: "EM bond investors and macro funds monitor EDR as an early indicator of balance of payments stress. High EDR combined with oil prices above $90/bbl flags shrinking central bank FX reserves, tighter domestic liquidity conditions, and narrowing scope for monetary easing."
    }
];

export const EnergyDependencyRatioPage: React.FC = () => {
    const { data: primaryMetric } = useLatestMetric(MID.BRENT_CRUDE_PRICE);
    const dataFreshness = getStaleness(primaryMetric?.lastUpdated, primaryMetric?.frequency);
    const jsonLd = {
        "@context": "https://schema.org",
        "@type": "TechArticle",
        "@id": "https://graphiquestor.com/methods/energy-dependency-ratio",
        "headline": "Energy Dependency Ratio — Methodology, Formula & Sovereign Vulnerability Analysis",
        "description": "Full methodology for the Energy Dependency Ratio (EDR): measuring a country's net energy import reliance as a percentage of domestic consumption, with oil price sensitivity analysis for India.",
        "url": "https://graphiquestor.com/methods/energy-dependency-ratio",
        "datePublished": "2026-04-10",
        "dateModified": "2026-04-10",
        "author": AuthorPersonSchema,
        "publisher": PublisherOrganizationSchema,
        "keywords": ["Energy Dependency Ratio", "India Energy Import", "Oil Price Impact", "Current Account Deficit", "Sovereign Macro Risk"]
    };
    const faqJsonLd = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": faqItems.map(({ question, answer }) => ({
            "@type": "Question",
            "name": question,
            "acceptedAnswer": {
                "@type": "Answer",
                "text": answer,
            },
        })),
    };

    return (
        <Box sx={{ py: 8, minHeight: '100vh', bgcolor: 'background.default' }}>
            <SEOManager
                title="Energy Dependency Ratio — Methodology & Sovereign Risk Analysis"
                description="How the Energy Dependency Ratio measures sovereign vulnerability to energy price shocks, with oil/CAD sensitivity analysis for India. Formula, data, and policy implications."
                keywords={["Energy Dependency Ratio", "India Oil Imports", "CAD Oil Sensitivity", "Energy Security Macro"]}
                canonicalUrl="https://graphiquestor.com/methods/energy-dependency-ratio"
                jsonLd={[jsonLd, faqJsonLd]}
            />

            <Container maxWidth="md">
                
                <MethodsSpokeBanner />
{/* Breadcrumb */}
                <Box mb={5} display="flex" alignItems="center" gap={1.5} flexWrap="wrap">
                    <Button component={Link} to="/glossary" startIcon={<ArrowLeft size={15} />}
                        sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main', bgcolor: 'transparent' } }}>Glossary</Button>
                    <Typography color="text.disabled" variant="caption">·</Typography>
                    <Button component={Link} to="/methodology"
                        sx={{ color: 'text.secondary', fontSize: '0.8rem', '&:hover': { color: 'primary.main', bgcolor: 'transparent' } }}>Methodology Hub</Button>
                    <Typography color="text.disabled" variant="caption">·</Typography>
                    <Typography variant="caption" color="text.secondary">Energy Dependency Ratio</Typography>
                </Box>

                {/* Hero */}
                <Box mb={8}>
                    <Chip label="Methods Article · Macro Indicators · Sovereign Risk" variant="outlined"
                        sx={{ mb: 3, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', fontSize: '0.7rem', borderColor: CHART_COLORS.expansion, color: CHART_COLORS.expansion }} />
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                        <Typography variant="h2" component="h1" fontWeight={700}>
                            Energy Dependency Ratio
                        </Typography>
                        <FreshnessChip status={dataFreshness.state} lastUpdated={primaryMetric?.lastUpdated} />
                    </Box>
                    <Typography component="p" variant="h6" color="text.secondary" sx={{ lineHeight: 1.7, fontWeight: 400 }}>
                        Quantifying how exposed a sovereign is to global energy price shocks — and translating that into direct current account and currency risk.
                    </Typography>
                </Box>

                {/* Definition */}
                <Paper elevation={0} sx={{ p: 5, mb: 4, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 3 }}>
                    <Typography component="h2" variant="h5" fontWeight={700} gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <BookOpen size={20} style={{ color: CHART_COLORS.expansion }} />
                        Definition &amp; Intuition
                    </Typography>
                    <Typography color="text.secondary" sx={{ lineHeight: 1.85, mb: 3 }}>
                        The Energy Dependency Ratio (EDR) measures what percentage of a country's primary energy consumption is satisfied by <strong style={{ color: CHART_COLORS.expansionSoft }}>net imports</strong> — i.e., it cannot produce domestically. A country with EDR = 88% (India) means nearly all energy must be imported, creating direct transmission from global oil markets to the domestic current account, currency, and inflation.
                    </Typography>
                    <Typography color="text.secondary" sx={{ lineHeight: 1.85 }}>
                        Negative values indicate net energy exporters (Russia, Saudi Arabia, USA after the shale revolution). The ratio is sourced from IEA World Energy Balances and uses the standardised "ktoe" (kiloton of oil equivalent) unit to normalise across coal, oil, gas, and renewables.
                    </Typography>
                    <Box sx={{ mt: 3, p: 3, bgcolor: alpha(CHART_COLORS.expansion, 0.05), borderRadius: 2, border: `1px solid ${alpha(CHART_COLORS.expansion, 0.15)}` }}>
                        <Typography component="p" variant="subtitle2" fontWeight={700} sx={{ color: CHART_COLORS.expansion }} mb={1}>India Context (2024)</Typography>
                        <Typography variant="body2" color="text.secondary">India imports ~88% of its petroleum, ~50% of its natural gas, and a declining but still significant share of its coal. The total energy import bill was approximately <strong style={{ color: CHART_COLORS.expansionSoft }}>$221 billion in FY2024</strong>, representing the single largest driver of the current account deficit.</Typography>
                    </Box>
                </Paper>

                {/* Formula */}
                <Paper elevation={0} sx={{ p: 5, mb: 4, bgcolor: 'background.paper', border: `1px solid ${alpha(CHART_COLORS.expansion, 0.25)}`, borderRadius: 3 }}>
                    <Typography component="h2" variant="h5" fontWeight={700} gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <FlaskConical size={20} style={{ color: CHART_COLORS.expansion }} />
                        Formula
                    </Typography>
                    <Box sx={{ p: 3, mb: 3, bgcolor: alpha(CHART_COLORS.line, 0.8), borderRadius: 2, fontFamily: CHART_FONT_FAMILY, fontSize: '0.9rem', color: CHART_COLORS.expansionSoft, lineHeight: 2, border: `1px solid ${alpha(CHART_COLORS.expansion, 0.15)}` }}>
                        <Box component="span" sx={{ color: CHART_COLORS.tick }}># Energy Dependency Ratio (IEA standard definition){'\n'}</Box>
                        EDR (%) = (Gross Imports − Gross Exports) / Gross Inland Consumption × 100{'\n\n'}
                        <Box component="span" sx={{ color: CHART_COLORS.tick }}># Where all quantities are in ktoe (kilotons of oil equivalent){'\n'}</Box>
                        <Box component="span" sx={{ color: CHART_COLORS.tick }}># Positive = net importer; Negative = net exporter{'\n'}</Box>
                    </Box>
                    <Box display="grid" gridTemplateColumns={{ xs: '1fr', sm: '1fr 1fr 1fr' }} gap={2}>
                        {[
                            { label: 'IEA World Energy Balances', desc: 'Primary source for standardised energy flow data by country and fuel type' },
                            { label: 'PPAC (India)', desc: 'Petroleum Planning & Analysis Cell — monthly petroleum import/consumption data' },
                            { label: 'Comtrade (UN)', desc: 'Cross-validation via HS codes 2701–2716 (fossil fuels) for bilateral trade flows' },
                        ].map(d => (
                            <Box key={d.label} sx={{ p: 3, bgcolor: 'background.paper', borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
                                <Typography variant="caption" sx={{ color: CHART_COLORS.expansionSoft, fontWeight: 700 }}>{d.label}</Typography>
                                <Typography variant="body2" color="text.secondary" mt={1}>{d.desc}</Typography>
                            </Box>
                        ))}
                    </Box>
                </Paper>

                {/* Cross-country bar chart */}
                <Paper elevation={0} sx={{ p: 5, mb: 4, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 3 }}>
                    <Typography component="h2" variant="h5" fontWeight={700} gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Activity size={20} style={{ color: CHART_COLORS.expansion }} />
                        Cross-Country Energy Dependency (2024, Illustrative)
                    </Typography>
                    <Typography variant="caption" color="text.disabled" display="block" mb={3}>
                        Negative = net energy exporter (self-sufficient). Positive = net importer (vulnerable to price shocks).
                    </Typography>
                    <Suspense fallback={<ChartSkeleton height={260} />}>
                        <EnergyDependencyRatioChart />
                    </Suspense>
                </Paper>

                {/* Oil Price Sensitivity Table */}
                <Paper elevation={0} sx={{ p: 5, mb: 4, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 3 }}>
                    <Typography component="h2" variant="h5" fontWeight={700} gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Zap size={20} style={{ color: CHART_COLORS.gold }} />
                        India Oil Price Sensitivity Matrix
                    </Typography>
                    <Typography variant="caption" color="text.disabled" display="block" mb={3}>
                        Every $10/bbl rise in Brent crude adds ~$15B to India's annual energy import bill. Scenario assumptions, not observations: the rows below are modelled oil-price paths, not measured outcomes.
                    </Typography>
                    <Box sx={{ overflowX: 'auto' }}>
                        <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse' }}>
                            <Box component="thead">
                                <Box component="tr" sx={{ bgcolor: 'background.paper' }}>
                                    {['Brent Crude', 'India CAD/GDP', 'INR Impact', 'RBI Policy Space'].map(h => (
                                        <Box key={h} component="th" sx={{ p: 2, textAlign: 'left', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'text.secondary', borderBottom: 1, borderColor: 'divider' }}>{h}</Box>
                                    ))}
                                </Box>
                            </Box>
                            <Box component="tbody">
                                {oilSensData.map(r => (
                                    <Box key={r.oil} component="tr" sx={{ '&:hover': { bgcolor: 'background.paper' }, borderBottom: 1, borderColor: 'divider' }}>
                                        <Box component="td" sx={{ p: 2, fontFamily: CHART_FONT_FAMILY, fontSize: '0.85rem', color: CHART_COLORS.goldSoft, fontWeight: 700 }}>{r.oil}/bbl</Box>
                                        <Box component="td" sx={{ p: 2, fontSize: '0.85rem', color: r.cadIndia.includes('5') || r.cadIndia.includes('4') ? CHART_COLORS.stress : CHART_COLORS.label }}>{r.cadIndia} of GDP</Box>
                                        <Box component="td" sx={{ p: 2, fontSize: '0.85rem', color: r.inrImpact.includes('8') || r.inrImpact.includes('5') ? CHART_COLORS.stress : CHART_COLORS.label }}>{r.inrImpact} depreciation</Box>
                                        <Box component="td" sx={{ p: 2 }}>
                                            <Chip label={r.rbiRoom} size="small" sx={{
                                                bgcolor: r.rbiRoom === 'Critical' ? alpha(CHART_COLORS.stress, 0.1) : r.rbiRoom === 'Constrained' ? alpha(CHART_COLORS.gold, 0.1) : alpha(CHART_COLORS.expansion, 0.1),
                                                color: r.rbiRoom === 'Critical' ? CHART_COLORS.stress : r.rbiRoom === 'Constrained' ? CHART_COLORS.gold : CHART_COLORS.expansionSoft,
                                                fontWeight: 600, fontSize: '0.7rem'
                                            }} />
                                        </Box>
                                    </Box>
                                ))}
                            </Box>
                        </Box>
                    </Box>
                </Paper>

                {/* Use Cases */}
                <Paper elevation={0} sx={{ p: 5, mb: 6, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 3 }}>
                    <Typography component="h2" variant="h5" fontWeight={700} gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Lightbulb size={20} style={{ color: CHART_COLORS.expansion }} />
                        Institutional Use Cases
                    </Typography>
                    <Box display="grid" gridTemplateColumns={{ xs: '1fr', md: '1fr 1fr' }} gap={3}>
                        {[
                            { role: 'EM Bond Investors', use: 'Monitor EDR as primary input to India sovereign credit risk model. EDR > 85% + oil > $100 triggers CAD/GDP warning threshold of 3.5% — watch INR-denominated bond duration.' },
                            { role: 'FX Traders', use: 'Use EDR × oil price change as a directional signal for INR/USD. EDR-adjusted oil sensitivity explains ~65% of structural INR depreciation over 5-year windows.' },
                            { role: 'Energy Commodities Desks', use: 'India\'s demand profile — driven by ~88% EDR import dependence — makes it one of the most price-inelastic large buyers. Monitor import data for demand destruction signals.' },
                            { role: 'Policy Analysts', use: 'EDR is the quantitative anchor for India\'s National Energy Security Strategy modeling — cross-referenced with renewable energy transition milestones to estimate EDR trajectory to 2030.' },
                        ].map(u => (
                            <Box key={u.role} sx={{ p: 3, bgcolor: alpha(CHART_COLORS.expansion, 0.04), borderRadius: 2, border: `1px solid ${alpha(CHART_COLORS.expansion, 0.12)}` }}>
                                <Typography component="p" variant="subtitle2" fontWeight={700} sx={{ color: CHART_COLORS.expansion }} mb={1}>{u.role}</Typography>
                                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.7 }}>{u.use}</Typography>
                            </Box>
                        ))}
                    </Box>
                </Paper>

                {/* FAQ */}
                <Paper elevation={0} sx={{ p: 5, mb: 6, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 3 }}>
                    <Typography component="h2" variant="h5" fontWeight={700} gutterBottom>
                        Energy Dependency Ratio FAQ
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, mt: 3 }}>
                        {faqItems.map(({ question, answer }) => (
                            <Box key={question}>
                                <Typography component="h3" variant="subtitle1" fontWeight={700} sx={{ color: CHART_COLORS.expansion, mb: 1 }}>
                                    {question}
                                </Typography>
                                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>
                                    {answer}
                                </Typography>
                            </Box>
                        ))}
                    </Box>
                </Paper>

                <Divider sx={{ mb: 5, opacity: 0.1 }} />
                <Box display="flex" gap={2} flexWrap="wrap" mb={8}>
                    <Button component={Link} to="/glossary/energy-dependency-ratio" variant="outlined" startIcon={<BookOpen size={14} />} sx={{ borderColor: 'divider', color: 'text.secondary' }}>Glossary Definition</Button>
                    <Button component={Link} to="/methodology" variant="outlined" startIcon={<Database size={14} />} sx={{ borderColor: 'divider', color: 'text.secondary' }}>Methodology Hub</Button>
                    <Button component={Link} to="/data-sources" variant="outlined" startIcon={<Link2 size={14} />} sx={{ borderColor: 'divider', color: 'text.secondary' }}>Data Sources</Button>
                    <Button component={Link} to="/" variant="contained" color="primary">View Live Dashboard →</Button>
                </Box>
                <RelatedContent />
                <RelatedMetrics />
            </Container>
        </Box>
    );
};
