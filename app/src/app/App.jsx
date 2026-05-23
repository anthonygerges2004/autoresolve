import { createElement } from 'react'
import { Route, Routes, Navigate, useLocation } from 'react-router-dom'
import { Box } from '@mui/material'
import Layout from '../components/layout/Layout.jsx'
import { routes } from './routes'
import { useAuth } from '../context/AuthContext'
import RealtimeSync from './RealtimeSync.jsx'

const authPaths = ['/login', '/register'];

function App() {
    const { auth } = useAuth();
    const location = useLocation();
    const isAuthPage = authPaths.includes(location.pathname);

    return (
        <Box
            sx={{
                width: '100%',
                px: isAuthPage ? 0 : { xs: 2, md: 3 },
                py: isAuthPage ? 0 : { xs: 2, md: 3 },
                ...(isAuthPage ? { flex: 1, display: 'flex', flexDirection: 'column', width: '100%' } : {}),
            }}
        >
            <Layout>
                <RealtimeSync />
                <Routes>
                    {auth
                        ? routes
                            .filter((r) => !authPaths.includes(r.path))
                            .map(({ path, element }) => (
                                <Route key={path} path={path} element={createElement(element)} />
                            ))
                        : routes
                            .filter((r) => authPaths.includes(r.path))
                            .map(({ path, element }) => (
                                <Route key={path} path={path} element={createElement(element)} />
                            ))
                    }
                    <Route
                        path="*"
                        element={<Navigate to={auth ? "/" : '/login'} replace />}
                    />
                </Routes>
            </Layout>
        </Box>
    );
}

export default App;