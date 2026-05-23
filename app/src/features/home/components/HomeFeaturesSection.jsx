import { Box, Card, CardContent, Grid, Typography } from '@mui/material';

const HomeFeaturesSection = ({ features }) => (
  <>
    <Typography variant="h5" fontWeight="bold" textAlign="center" mb={3}>
      What We Offer
    </Typography>
    <Grid container spacing={3}>
      {features.map((f) => (
        <Grid size={{ xs: 12, sm: 6, md: 3 }} key={f.title}>
          <Card elevation={2} sx={{ height: '100%', textAlign: 'center', p: 1 }}>
            <CardContent>
              <Box mb={1}>{f.icon}</Box>
              <Typography variant="h6" fontWeight="bold" gutterBottom>
                {f.title}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {f.description}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      ))}
    </Grid>
  </>
);

export default HomeFeaturesSection;
