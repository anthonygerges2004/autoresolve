import { useCallback } from 'react';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import { Alert, Button, CircularProgress, Link, Paper, Stack, TextField, Typography } from '@mui/material';
import { register, login } from '../services/auth.service';
import { useAuth } from '../../../context/AuthContext';
import { APP_NAME } from '../../../constants.js';
import { useAsyncField } from '../../../hooks/useAsyncField';
import { useFormField } from '../../../hooks/useFormField';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const Register = () => {
    const { signIn } = useAuth();
    const navigate = useNavigate();

    const fullNameField = useFormField('', {
        validate: (v) => (!String(v).trim() ? 'Full name is required' : ''),
    });

    const phoneField = useFormField('', {
        validate: (v) => (!String(v).trim() ? 'Phone is required' : ''),
    });

    const emailField = useFormField('', {
        validate: (v) => {
            const t = String(v).trim();
            if (!t) return 'Email is required';
            if (!EMAIL_RE.test(t)) return 'Enter a valid email';
            return '';
        },
    });

    const passwordField = useFormField('', {
        validate: (v) => {
            if (!String(v)) return 'Password is required';
            if (String(v).length < 8) return 'Use at least 8 characters';
            return '';
        },
    });

    const registerAndSignIn = useCallback(async () => {
        const nameParts = fullNameField.value.trim().split(/\s+/).filter(Boolean);
        const user_first_name = nameParts[0] || '';
        const user_last_name = nameParts.length > 1 ? nameParts.slice(1).join(' ') : user_first_name;

        const { ok: regOk, data: regData } = await register({
            user_email: String(emailField.value).trim(),
            user_password: passwordField.value,
            user_first_name,
            user_last_name,
            user_phone: String(phoneField.value).trim(),
        });

        if (!regOk) {
            const details = regData?.details;
            const detailMsg =
                details && typeof details === 'object'
                    ? Object.values(details).filter(Boolean).join(' ')
                    : '';
            throw new Error(
                [regData?.message, detailMsg].filter(Boolean).join(' — ') || 'Registration failed.',
            );
        }

        const { ok: loginOk, data } = await login({
            user_email: String(emailField.value).trim(),
            user_password: passwordField.value,
        });

        if (loginOk && data.token) {
            signIn({ ...data.user, token: data.token });
            navigate('/');
            return data;
        }
        throw new Error(data?.message || 'Registration succeeded, but login failed.');
    }, [emailField.value, fullNameField.value, navigate, passwordField.value, phoneField.value, signIn]);

    const { run, loading, error: submitError, clearError } = useAsyncField(registerAndSignIn);

    const handleSubmit = async (e) => {
        e.preventDefault();
        clearError();
        const errs = [
            fullNameField.validateNow(),
            phoneField.validateNow(),
            emailField.validateNow(),
            passwordField.validateNow(),
        ];
        if (errs.some(Boolean)) return;

        try {
            await run();
        } catch {
            /* surfaced via submitError */
        }
    };

    return (
        <Paper sx={{ p: 3, width: '100%', maxWidth: 480 }}>
                <Typography variant="overline" color="text.secondary" display="block">
                    {APP_NAME}
                </Typography>
                <Typography variant="h5" sx={{ mb: 2 }}>
                    Create account
                </Typography>

                <Stack component="form" spacing={2} onSubmit={handleSubmit}>
                    <TextField
                        label="Full name"
                        name="user_full_name"
                        autoComplete="name"
                        value={fullNameField.value}
                        onChange={fullNameField.onChange}
                        onBlur={fullNameField.onBlur}
                        error={fullNameField.showError}
                        helperText={
                            fullNameField.showError
                                ? fullNameField.error
                                : 'First and last name (e.g. Jane Doe), or a single name is accepted.'
                        }
                        required
                        fullWidth
                    />
                    <TextField
                        label="Phone"
                        name="user_phone"
                        autoComplete="tel"
                        value={phoneField.value}
                        onChange={phoneField.onChange}
                        onBlur={phoneField.onBlur}
                        error={phoneField.showError}
                        helperText={phoneField.showError ? phoneField.error : ' '}
                        required
                        fullWidth
                    />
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
                        name="password"
                        type="password"
                        autoComplete="new-password"
                        value={passwordField.value}
                        onChange={passwordField.onChange}
                        onBlur={passwordField.onBlur}
                        error={passwordField.showError}
                        helperText={
                            passwordField.showError
                                ? passwordField.error
                                : 'At least 8 characters (required by the server).'
                        }
                        required
                        fullWidth
                    />

                    {submitError ? <Alert severity="error">{submitError}</Alert> : null}

                    <Button type="submit" variant="contained" disabled={loading} startIcon={loading ? <CircularProgress size={18} color="inherit" /> : null}>
                        {loading ? 'Creating account…' : 'Register'}
                    </Button>

                    <Typography variant="body2">
                        Already have an account?{' '}
                        <Link component={RouterLink} to="/login">
                            Login
                        </Link>
                    </Typography>
                </Stack>
            </Paper>
    );
};

export default Register;
