import { Container, Typography, Box } from '@mui/material';
import { SEOManager } from '@/components/SEOManager';

export const RefundPolicy = () => {
    return (
        <Container maxWidth="md" sx={{ py: 8 }}>
            <SEOManager
                title="Refund & Cancellation Policy | GraphiQuestor"
                description="Refund and cancellation policy for GraphiQuestor API subscriptions, including the 30-day money back guarantee."
                keywords={['Refund Policy', 'Cancellation Policy', 'GraphiQuestor API']}
                canonical="/refunds/"
            />
            <Typography variant="h1" component="h1" gutterBottom>Refund &amp; Cancellation Policy</Typography>
            <Box sx={{ mt: 4 }}>
                <Typography paragraph sx={{ color: 'text.secondary' }}>
                    GraphiQuestor is operated and published by <strong>FounderHQ LLP</strong>. This policy covers
                    the paid API subscription sold on <strong>/api-access</strong>.
                </Typography>

                <Typography variant="h6">1. What you are buying</Typography>
                <Typography paragraph>
                    A 30-day licence to the GraphiQuestor REST API, limited to 10,000 requests per day. Access is
                    delivered as an API key immediately after payment, to the email address you enter at checkout.
                </Typography>

                <Typography variant="h6">2. 30-day money back guarantee</Typography>
                <Typography paragraph>
                    If the API does not work for your use case, ask for a refund within 30 days of payment and we
                    will refund the full amount to the original payment method. Email{' '}
                    <a href="mailto:api@graphiquestor.com?subject=Refund%20request">api@graphiquestor.com</a> from the
                    address the key was issued to, with your Razorpay payment id. We process approved refunds within
                    5 working days; your bank may take up to 7 further working days to show the credit.
                </Typography>

                <Typography variant="h6">3. Delivery and shipping</Typography>
                <Typography paragraph>
                    The API is a digital product. Delivery is immediate and electronic: your key appears on screen at
                    checkout and is emailed to the address you enter. There is no physical shipping, no courier and no
                    shipping charge on any order.
                </Typography>

                <Typography variant="h6">4. Cancellation</Typography>
                <Typography paragraph>
                    Access does not renew automatically. Each payment buys 30 days of access, and access simply
                    expires at the end of that period unless you pay again. To stop early, email us and we will revoke
                    the key the same day. Revoking a key does not by itself create a refund; the guarantee in section 2
                    applies.
                </Typography>

                <Typography variant="h6">5. When a refund is not available</Typography>
                <Typography paragraph>
                    We may decline a refund where the key has been shared, resold or redistributed, or where the
                    request volume shows the API was used to extract and republish the dataset, which the
                    <a href="/terms"> Terms of Service</a> prohibit.
                </Typography>

                <Typography variant="h6">6. Failed or duplicate payments</Typography>
                <Typography paragraph>
                    If a payment was captured but no key reached you, or you were charged twice, email us with the
                    payment id and we will issue the key or refund the duplicate in full.
                </Typography>

                <Typography variant="h6">7. Contact</Typography>
                <Typography paragraph>
                    <a href="mailto:api@graphiquestor.com">api@graphiquestor.com</a> — FounderHQ LLP.
                </Typography>
            </Box>
        </Container>
    );
};

export default RefundPolicy;
