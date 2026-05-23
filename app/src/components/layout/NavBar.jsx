import { useState } from 'react';
import {
    AppBar,
    Box,
    Button,
    Chip,
    Divider,
    Drawer,
    IconButton,
    List,
    ListItemButton,
    ListItemText,
    Toolbar,
    Typography,
    useMediaQuery,
    useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import { useAuth } from '../../context/AuthContext';
import { NavLink, useNavigate } from 'react-router-dom';
import { APP_NAME } from '../../constants.js';
import { roleFromToken } from '../../utils/utils';
import VideoCallSupport from '../videocall/VideoCallSupport.jsx';

const navLinks = [
    { to: '/', label: 'Home' },
    { to: '/about', label: 'About' },
    { to: '/dashboard', label: 'Dashboard' },
];

const DRAWER_WIDTH = 280;

const NavBar = () => {
    const theme = useTheme();
    const isNarrow = useMediaQuery(theme.breakpoints.down('md'));
    const [mobileOpen, setMobileOpen] = useState(false);
    const { auth, signOut } = useAuth();
    const navigate = useNavigate();
    const normalizedRole = String(auth?.role || roleFromToken(auth?.token) || 'user').toLowerCase();
    const roleChip = (() => {
        if (normalizedRole === 'admin') return { label: 'Admin', color: 'secondary' };
        if (normalizedRole === 'sub_admin') return { label: 'Sub Admin', color: 'info' };
        return { label: 'User', color: 'default' };
    })();

    const handleSignOut = () => {
        signOut();
        setMobileOpen(false);
        navigate('/login');
    };

    const closeDrawer = () => setMobileOpen(false);

    const drawer = (
        <Box sx={{ pt: 1, pb: 2 }} role="presentation" onClick={closeDrawer}>
            <Box sx={{ px: 2, py: 1.5 }}>
                <Typography variant="subtitle2" color="text.secondary">
                    Signed in as
                </Typography>
                <Typography variant="body2" fontWeight={600} sx={{ wordBreak: 'break-word' }}>
                    {[auth?.user_first_name, auth?.user_last_name].filter(Boolean).join(' ') || auth?.user_email}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Balance: <strong>${Number(auth?.account_balance || 0)}</strong>
                </Typography>
                <Chip size="small" label={roleChip.label} color={roleChip.color} sx={{ mt: 1 }} />
            </Box>
            <Divider sx={{ my: 1 }} />
            <List dense disablePadding>
                {navLinks.map((link) => (
                    <ListItemButton
                        key={link.to}
                        component={NavLink}
                        to={link.to}
                        sx={{
                            '&.active': { bgcolor: 'action.selected', borderRight: 3, borderColor: 'primary.main' },
                        }}
                    >
                        <ListItemText primary={link.label} primaryTypographyProps={{ fontWeight: 500 }} />
                    </ListItemButton>
                ))}
            </List>
            <Divider sx={{ my: 1 }} />
            <Box sx={{ px: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                {auth?.token ? <VideoCallSupport /> : null}
                <Button fullWidth variant="outlined" color="inherit" onClick={handleSignOut}>
                    Log out
                </Button>
            </Box>
        </Box>
    );

    return (
        <AppBar position="sticky" elevation={0} sx={{ mb: { xs: 2, md: 3 }, borderBottom: 1, borderColor: 'divider' }}>
            <Toolbar sx={{ minHeight: { xs: 56, sm: 64 }, gap: 1, flexWrap: 'nowrap' }}>
                {isNarrow ? (
                    <>
                        <IconButton
                            color="inherit"
                            edge="start"
                            aria-label="Open menu"
                            onClick={() => setMobileOpen(true)}
                            sx={{ mr: 0.5 }}
                        >
                            <MenuIcon />
                        </IconButton>
                        <Drawer
                            anchor="left"
                            open={mobileOpen}
                            onClose={closeDrawer}
                            slotProps={{
                                paper: { sx: { width: DRAWER_WIDTH, boxSizing: 'border-box' } },
                            }}
                        >
                            {drawer}
                        </Drawer>
                    </>
                ) : null}

                <Box sx={{ display: 'flex', flexDirection: 'column', mr: isNarrow ? 0 : 2, minWidth: 0, flexShrink: 0 }}>
                    <Typography variant="h6" fontWeight={700} noWrap component="span">
                        {APP_NAME}
                    </Typography>
                    {!isNarrow ? (
                        <Typography variant="caption" sx={{ opacity: 0.92 }}>
                            Balance: ${Number(auth?.account_balance || 0)}
                        </Typography>
                    ) : null}
                </Box>

                {!isNarrow ? (
                    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', flexGrow: 1, alignItems: 'center' }}>
                        {navLinks.map((link) => (
                            <Button
                                key={link.to}
                                color="inherit"
                                component={NavLink}
                                to={link.to}
                                sx={{
                                    borderRadius: 2,
                                    px: 1.5,
                                    '&.active': { bgcolor: 'rgba(255,255,255,0.18)' },
                                }}
                            >
                                {link.label}
                            </Button>
                        ))}
                    </Box>
                ) : (
                    <Box sx={{ flexGrow: 1 }} />
                )}

                {!isNarrow ? (
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexShrink: 0 }}>
                        {auth?.token ? <VideoCallSupport /> : null}
                        <Chip
                            size="small"
                            label={roleChip.label}
                            color={roleChip.color}
                            sx={{ height: 26, fontWeight: 600 }}
                        />
                        <Typography variant="body2" sx={{ color: 'inherit', opacity: 0.9, maxWidth: 200 }} noWrap>
                            {[auth?.user_first_name, auth?.user_last_name].filter(Boolean).join(' ') || auth?.user_email}
                        </Typography>
                        <Button color="inherit" onClick={handleSignOut}>
                            Logout
                        </Button>
                    </Box>
                ) : null}
            </Toolbar>
        </AppBar>
    );
};

export default NavBar;
