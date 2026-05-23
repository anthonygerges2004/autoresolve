import { Box, Typography } from '@mui/material';

// Centered empty  no-data message for tables and lists
export default function EmptyState({ message, minHeight = 120 }) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight,
        py: 2,
        px: 2,
      }}
    >
      <Typography color="text.secondary" textAlign="center">
        {message}
      </Typography>
    </Box>
  );
}
