import { Container, Typography, Box } from '@mui/material';
import { SEOManager } from '@/components/SEOManager';

export const PrivacyPolicy = () => {
    return (
        <Container maxWidth="md" sx={{ py: 8 }}>
            <SEOManager 
                title="Privacy Policy | GraphiQuestor"
                description="Our commitment to your data privacy and security. Learn how GraphiQuestor handles user information."
                keywords={['Privacy Policy', 'Data Security', 'GraphiQuestor Privacy']}
            />
            <Typography variant="h1" component="h1" gutterBottom>Privacy Policy</Typography>
            <Box sx={{ mt: 4 }}>
                <Typography paragraph sx={{ color: 'text.secondary' }}>
                    GraphiQuestor is operated and published by <strong>FounderHQ LLP</strong>. References to
                    &quot;GraphiQuestor&quot;, &quot;we&quot;, or &quot;us&quot; in this document mean FounderHQ LLP.
                </Typography>
                <Typography variant="h6">1. Data Collection</Typography>
                <Typography paragraph>
                    We collect minimal personal data required for billing and authentication via Razorpay and Supabase.
                </Typography>
                <Typography variant="h6">2. Third-Party Services</Typography>
                <Typography paragraph>
                    We use Razorpay for payment processing (card details are handled by Razorpay and never reach us) and Supabase for authentication and database management.
                </Typography>
                <Typography variant="h6">3. API Keys</Typography>
                <Typography paragraph>
                    Your API key is private. Do not share it. We track usage to enforce quotas.
                </Typography>
            </Box>
        </Container>
    );
};
