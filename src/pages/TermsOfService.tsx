import { Container, Typography, Box } from '@mui/material';
import { SEOManager } from '@/components/SEOManager';

export const TermsOfService = () => {
    return (
        <Container maxWidth="md" sx={{ py: 8 }}>
            <SEOManager 
                title="Terms of Service | GraphiQuestor"
                description="Terms and conditions for using the GraphiQuestor platform and its institutional intelligence tools."
                keywords={['Terms of Service', 'User Agreement', 'GraphiQuestor Terms']}
            />
            <Typography variant="h1" component="h1" gutterBottom>Terms of Service</Typography>
            <Box sx={{ mt: 4 }}>
                <Typography paragraph sx={{ color: 'text.secondary' }}>
                    GraphiQuestor is operated and published by <strong>FounderHQ LLP</strong>. References to
                    &quot;GraphiQuestor&quot;, &quot;we&quot;, or &quot;us&quot; in this document mean FounderHQ LLP.
                </Typography>
                <Typography variant="h6">1. API Usage</Typography>
                <Typography paragraph>
                    GraphiQuestor provides API access to institutional clients for market intelligence and macro data.
                    Redistribution of raw data without explicit written consent is prohibited.
                </Typography>
                <Typography variant="h6">2. Subscription & Payments</Typography>
                <Typography paragraph>
                    Payments are processed by Razorpay. Each payment buys 30 days of API access and does not renew
                    automatically. Refunds and cancellation are covered by our{' '}
                    <a href="/refunds">Refund &amp; Cancellation Policy</a>.
                </Typography>
                <Typography variant="h6">3. Professional Tier Quotas</Typography>
                <Typography paragraph>
                    Professional tier is limited to 10,000 calls per day unless otherwise negotiated for Institutional clients.
                </Typography>
                {/* Simplified for now */}
            </Box>
        </Container>
    );
};
