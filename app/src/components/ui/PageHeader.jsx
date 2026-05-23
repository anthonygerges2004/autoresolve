import { Box, Typography } from '@mui/material';


export default function PageHeader({ title, subtitle, action = null }) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        alignItems: { xs: 'flex-start', sm: 'flex-end' },
        justifyContent: 'space-between',
        gap: 2,
        mb: 0,
      }}
    >
      <Box>
        <Typography variant="h4" component="h1" fontWeight={700} gutterBottom={!!subtitle}>
          {title}
        </Typography>
        {subtitle ? (
          <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 640 }}>
            {subtitle}
          </Typography>
        ) : null}
      </Box>
      {action}
    </Box>
  );
}
