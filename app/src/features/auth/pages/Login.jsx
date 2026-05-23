import { useCallback } from 'react';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import { Alert, Button, CircularProgress, Link, Paper, Stack, TextField, Typography } from '@mui/material';
import { login } from '../services/auth.service';
import { useAuth } from '../../../context/AuthContext';
import { APP_NAME } from '../../../constants.js';
import { useAsyncField } from '../../../hooks/useAsyncField';
import { useFormField } from '../../../hooks/useFormField';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const Login = () => {
    const { signIn } = useAuth();
    const navigate = useNavigate();

    const emailField = useFormField('', {
        validate: (v) => {
            const t = String(v).trim();
            if (!t) return 'Email is required';
            if (!EMAIL_RE.test(t)) return 'Enter a valid email';
            return '';
        },
    });

    const passwordField = useFormField('', {
        validate: (v) => (!String(v) ? 'Password is required' : ''),
    });

    const submitLogin = useCallback(
        async (payload) => {
            const { ok, data } = await login(payload);
            if (ok && data.token) {
                signIn({ ...data.user, token: data.token });
                navigate('/');
                return data;
            }
            throw new Error(data?.message || 'Login failed.');
        },
        [navigate, signIn],
    );

    const { run, loading, error: submitError, clearError } = useAsyncField(submitLogin);

    const handleSubmit = async (e) => {
        e.preventDefault();
        clearError();
        const emailErr = emailField.validateNow();
        const passErr = passwordField.validateNow();
        if (emailErr || passErr) return;

        try {
            await run({
                user_email: String(emailField.value).trim(),
                user_password: passwordField.value,
            });
        } catch {
            /* surfaced via submitError */
        }
    };

    return (
        <Paper sx={{ p: 3, width: '100%', maxWidth: 460 }}>
                <Typography variant="overline" color="text.secondary" display="block">
                    {APP_NAME}
                </Typography>
                <Typography variant="h5" sx={{ mb: 2 }}>
                    Sign in
                </Typography>

                <Stack component="form" spacing={2} onSubmit={handleSubmit}>
                    <TextField
                        label="Email"
                        name="user_email"
                        type="email"
                        autoComplete="email"
                        value={emailField.value}
                        onChange={emailField.onChange}
                        onBlur={emailField.onBlur}
                        error={emailField.showError}
                        helperText={emailField.showError ? emailField.error : ' '}
                        required
                        fullWidth
                    />
                    <TextField
                        label="Password"
                        name="user_password"
                        type="password"
                        autoComplete="current-password"
                        value={passwordField.value}
                        onChange={passwordField.onChange}
                        onBlur={passwordField.onBlur}
                        error={passwordField.showError}
                        helperText={passwordField.showError ? passwordField.error : ' '}
                        required
                        fullWidth
                    />

                    {submitError ? <Alert severity="error">{submitError}</Alert> : null}

                    <Button type="submit" variant="contained" disabled={loading} startIcon={loading ? <CircularProgress size={18} color="inherit" /> : null}>
                        {loading ? 'Signing in…' : 'Login'}
                    </Button>

                    <Typography variant="body2">
                        Don&apos;t have an account?{' '}
                        <Link component={RouterLink} to="/register">
                            Register
                        </Link>
                    </Typography>
                </Stack>
            </Paper>
    );
};

export default Login;
