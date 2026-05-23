import { Alert, Stack } from '@mui/material';

const HomeAlerts = ({ error, success, clearError, clearSuccess }) => (
  <Stack spacing={2} sx={{ mb: 3 }}>
    {error ? <Alert severity="error" onClose={clearError}>{error}</Alert> : null}
    {success ? <Alert severity="success" onClose={clearSuccess}>{success}</Alert> : null}
  </Stack>
);

export default HomeAlerts;
