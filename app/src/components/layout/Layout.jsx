import { Box, Typography } from "@mui/material";
import NavBar from "./NavBar";
import { useAuth } from '../../context/AuthContext';
import { APP_NAME } from '../../constants.js';

const Layout = ({ children }) => {
  const { auth } = useAuth();

  const mainSx = auth
    ? { flex: 1, pb: 4 }
    : {
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        px: 2,
        py: 2,
      };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', display: 'flex', flexDirection: 'column' }}>
      {auth && <NavBar />}
      <Box component="main" sx={mainSx}>{children}</Box>
      {auth ? (
        <Box
          component="footer"
          sx={{
            py: 2,
            px: 2,
            textAlign: 'center',
            borderTop: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <Typography variant="caption" color="text.secondary">
            {APP_NAME} - AutoResolve - 
          </Typography>
        </Box>
      ) : null}
    </Box>
  );
};

export default Layout;