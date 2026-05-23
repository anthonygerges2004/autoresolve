import { Box, CircularProgress, Typography } from '@mui/material';

// Full-width loading placeholder (dashboards, heavy pages)
export default function LoadingState({ message = 'Loading…', minHeight = 280 }) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        minHeight,
      }}
    >
      <CircularProgress />
      <Typography variant="body2" color="text.secondary">
        {message}
      </Typography>
    </Box>
  );
}
