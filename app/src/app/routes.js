// src/app/routes.js
import { Home, About } from '../pages';
import Dashboard from '../features/dashboard/pages/Dashboard';
import Login from '../features/auth/pages/Login';
import Register from '../features/auth/pages/Register';

export const routes = [
    { path: '/', element: Home },
    { path: '/about', element: About },
    { path: '/dashboard', element: Dashboard },
    { path: '/login', element: Login },
    { path: '/register', element: Register },
];