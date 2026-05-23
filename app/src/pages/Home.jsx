import { useCallback, useEffect, useRef, useState } from 'react';
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Divider,
    InputAdornment,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SearchIcon from '@mui/icons-material/Search';
import CameraAltIcon from '@mui/icons-material/CameraAlt';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import PersonIcon from '@mui/icons-material/Person';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isAdminRole } from '../utils/utils';
import { APP_NAME } from '../constants.js';
import EmptyState from '../components/ui/EmptyState.jsx';
import { useHomePage } from '../features/home/hooks/useHomePage';
import HomeAlerts from '../features/home/components/HomeAlerts';
import HomeFeaturesSection from '../features/home/components/HomeFeaturesSection';

const PLATE_PREFIXES = ['A', 'B', 'G', 'S', 'O', 'T'];
const MIN_VEHICLE_YEAR = 1886;
const MAX_VEHICLE_YEAR = 2026;

const Home = () => {
    const { homeFeatureCards } = useHomePage();
    const { auth, signIn, getAuthHeaders } = useAuth();
    const isAdmin = isAdminRole(auth);

    const [plate, setPlate] = useState('');
    const [prefix, setPrefix] = useState('A');
    const [vehicle, setVehicle] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [payingTicketId, setPayingTicketId] = useState(null);
    const [addingTicket, setAddingTicket] = useState(false);
    const [savingVehicle, setSavingVehicle] = useState(false);
    const [deletingVehicle, setDeletingVehicle] = useState(false);
    const [ownerSearchName, setOwnerSearchName] = useState('');
    const [ownerSearchLoading, setOwnerSearchLoading] = useState(false);
    const [ownerSearchResults, setOwnerSearchResults] = useState([]);
    const [vehicleForm, setVehicleForm] = useState({
        plate_number: '',
        vehicle_make: '',
        vehicle_year: '',
        vehicle_color: '',
        vehicle_registration_status: 'Registered',
        is_locked: false,
        vehicle_owner_name: '',
        vehicle_owner_number: '',
    });
    const [newTicket, setNewTicket] = useState({
        ticket_description: '',
        ticket_location: '',
        ticket_amount: '',
        ticket_due_date: '',
    });
    const [searched, setSearched] = useState(false);
    const [lastSearchedPlate, setLastSearchedPlate] = useState('');
    const [cameraOpen, setCameraOpen] = useState(false);
    const [ocrLoading, setOcrLoading] = useState(false);
    const [ocrError, setOcrError] = useState('');
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [searchParams, setSearchParams] = useSearchParams();

    const videoRef = useRef(null);
    const streamRef = useRef(null);

    const handlePlateChange = (e) => {
        const val = e.target.value.replace(/\D/g, ''); // digits only
        if (val.length <= 7) setPlate(val);
    };

    // FIX: Stable runSearch using useCallback so it can safely be used in effects and other callbacks
    const runSearch = useCallback(async (fullPlate) => {
        if (!fullPlate || !fullPlate.trim()) return;

        setLoading(true);
        setError('');
        setSuccess('');
        setVehicle(null);
        setSearched(true);
        setLastSearchedPlate(fullPlate);

        try {
            const res = await fetch(`/api/vehicles/search?plate=${encodeURIComponent(fullPlate.trim())}`, {
                headers: { ...getAuthHeaders() },
            });

            if (res.status === 401) {
                setError('Please login first to search vehicles.');
                return;
            }
            if (res.status === 404) {
                setError(`No vehicle found with plate number ${fullPlate}.`);
                return;
            }
            if (res.status === 403) {
                const payload = await res.json().catch(() => ({}));
                setError(payload?.message || 'You are not allowed to view this vehicle.');
                return;
            }
            if (!res.ok) {
                setError('Failed to fetch vehicle information.');
                return;
            }

            const data = await res.json();
            setVehicle(data);
            setVehicleForm({
                plate_number: data.plate_number || '',
                vehicle_make: data.vehicle_make || '',
                vehicle_year: data.vehicle_year || '',
                vehicle_color: data.vehicle_color || '',
                vehicle_registration_status: data.vehicle_registration_status || 'Registered',
                is_locked: Boolean(data.is_locked),
                vehicle_owner_name:
                    data.vehicle_owner_name ||
                    [auth?.user_first_name, auth?.user_last_name].filter(Boolean).join(' ') ||
                    auth?.user_email ||
                    '',
                vehicle_owner_number: data.vehicle_owner_number || auth?.user_phone || '70000000',
            });
        } catch {
            setError('An error occurred while searching. Please try again.');
        } finally {
            setLoading(false);
        }
    }, [auth?.user_email, auth?.user_first_name, auth?.user_last_name, auth?.user_phone, getAuthHeaders]);

    // FIX: handleSearch is now stable via useCallback and builds fullPlate itself
    const handleSearch = useCallback(async (e) => {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        if (!plate.trim()) return;
        const fullPlate = `${prefix}${plate.trim()}`;
        await runSearch(fullPlate);
    }, [plate, prefix, runSearch]);

    // --- Camera helpers ---
    const stopCamera = useCallback(() => {
        const stream = streamRef.current;
        if (stream) {
            stream.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
        setCameraOpen(false);
    }, []);

    const openCamera = async () => {
        setOcrError('');
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment' },
                audio: false,
            });
            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
            setCameraOpen(true);
        } catch {
            setOcrError('Could not open camera. Please allow camera permission.');
        }
    };

    const handleDetectPlateFromCamera = async () => {
        if (!videoRef.current) return;
        setOcrLoading(true);
        setOcrError('');
        try {
            const video = videoRef.current;
            const canvas = document.createElement('canvas');
            canvas.width = video.videoWidth || 1280;
            canvas.height = video.videoHeight || 720;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('No canvas context');
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageDataUrl = canvas.toDataURL('image/jpeg', 0.92);

            const { default: Tesseract } = await import('tesseract.js');
            const ocrResult = await Tesseract.recognize(imageDataUrl, 'eng', {
                logger: () => undefined,
            });
            const rawText = String(ocrResult?.data?.text || '');

            const normalizeRes = await fetch('/api/vehicles/normalize-plate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify({ rawText }),
            });
            const normalizedPayload = await normalizeRes.json().catch(() => ({}));
            if (!normalizeRes.ok || !normalizedPayload?.normalized) {
                setOcrError(normalizedPayload?.message || 'Could not detect a valid plate from camera image.');
                return;
            }

            const normalized = String(normalizedPayload.normalized);
            // FIX: update UI state then call runSearch directly with the normalized plate
            setPrefix(normalized.charAt(0));
            setPlate(normalized.slice(1));
            await runSearch(normalized);
            stopCamera();
        } catch {
            setOcrError('Plate detection failed. Try holding camera steady and improving lighting.');
        } finally {
            setOcrLoading(false);
        }
    };

    const handlePhotoUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploadingPhoto(true);
        setOcrError('');
        try {
            const imageDataUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(new Error('Failed to read file.'));
                reader.readAsDataURL(file);
            });

            const { default: Tesseract } = await import('tesseract.js');
            const ocrResult = await Tesseract.recognize(imageDataUrl, 'eng', {
                logger: () => undefined,
            });
            const rawText = String(ocrResult?.data?.text || '');

            const normalizeRes = await fetch('/api/vehicles/normalize-plate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify({ rawText }),
            });
            const normalizedPayload = await normalizeRes.json().catch(() => ({}));
            if (!normalizeRes.ok || !normalizedPayload?.normalized) {
                setOcrError(normalizedPayload?.message || 'Could not detect a valid plate from uploaded photo.');
                return;
            }

            const normalized = String(normalizedPayload.normalized);
            // FIX: call runSearch directly with normalized plate — no stale state risk
            setPrefix(normalized.charAt(0));
            setPlate(normalized.slice(1));
            await runSearch(normalized);
        } catch {
            setOcrError('Plate detection from image failed. Please try a clearer photo.');
        } finally {
            setUploadingPhoto(false);
            e.target.value = '';
        }
    };

    // FIX: stable stopCamera reference used in cleanup
    useEffect(() => () => stopCamera(), [stopCamera]);

    // FIX: use runSearch directly with the plate from searchParams; no handleSearch dependency needed
    useEffect(() => {
        const compact = String(searchParams.get('plate') || '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '');
        const match = compact.match(/^([A-Z]+)(\d{1,7})$/);
        if (!auth?.token || !match) return;

        const nextPlate = `${match[1]}${match[2]}`;
        if (nextPlate === lastSearchedPlate) return;

        setPrefix(match[1].charAt(0));
        setPlate(match[2]);
        runSearch(nextPlate);
        setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            next.delete('plate');
            return next;
        }, { replace: true });
    }, [auth?.token, lastSearchedPlate, runSearch, searchParams, setSearchParams]);

    // --- Vehicle form helpers ---
    const handleVehicleField = (field, value) => {
        setVehicleForm((prev) => ({ ...prev, [field]: value }));
    };

    const getAdminPlateParts = () => {
        const plateValue = String(vehicleForm.plate_number || '').trim().toUpperCase();
        const match = plateValue.match(/^([A-Z]+)?(\d{0,7})$/);
        const prefixPart = match?.[1] || PLATE_PREFIXES[0];
        const digitsPart = match?.[2] || '';
        return { prefixPart, digitsPart };
    };

    const handleAdminPlatePrefixChange = (nextPrefix) => {
        const { digitsPart } = getAdminPlateParts();
        handleVehicleField('plate_number', `${String(nextPrefix || '').toUpperCase()}${digitsPart}`);
    };

    const handleAdminPlateDigitsChange = (rawValue) => {
        const digits = String(rawValue || '').replace(/\D/g, '').slice(0, 7);
        const { prefixPart } = getAdminPlateParts();
        handleVehicleField('plate_number', `${prefixPart}${digits}`);
    };

    const handleVehicleYearChange = (rawValue) => {
        if (rawValue === '') {
            handleVehicleField('vehicle_year', '');
            return;
        }
        const digitsOnly = String(rawValue).replace(/\D/g, '').slice(0, 4);
        handleVehicleField('vehicle_year', digitsOnly);
    };

    const formatApiError = (payload, fallback) => {
        if (!payload) return fallback;
        if (payload.message && payload.details && typeof payload.details === 'object') {
            const detailMessages = Object.values(payload.details).filter(Boolean).join(', ');
            return detailMessages ? `${payload.message}: ${detailMessages}` : payload.message;
        }
        if (payload.message) return payload.message;
        return fallback;
    };

    const buildVehiclePayload = () => ({
        plate_number: String(vehicleForm.plate_number || '').trim().toUpperCase(),
        vehicle_make: String(vehicleForm.vehicle_make || '').trim(),
        vehicle_year: Number(vehicleForm.vehicle_year),
        vehicle_color: String(vehicleForm.vehicle_color || '').trim(),
        vehicle_registration_status: String(vehicleForm.vehicle_registration_status || '').trim(),
        is_locked: Boolean(vehicleForm.is_locked),
        vehicle_owner_name:
            String(vehicleForm.vehicle_owner_name || '').trim() ||
            [auth?.user_first_name, auth?.user_last_name].filter(Boolean).join(' ') ||
            auth?.user_email ||
            'Owner',
        vehicle_owner_number:
            String(vehicleForm.vehicle_owner_number || '').replace(/\D/g, '') || '70000000',
    });

    const handleAddVehicle = async (e) => {
        e.preventDefault();
        const candidate = buildVehiclePayload();
        if (
            !candidate.plate_number ||
            !candidate.vehicle_make ||
            !candidate.vehicle_color ||
            !candidate.vehicle_registration_status
        ) {
            setError('Please fill plate number, make, color, and registration status.');
            setSuccess('');
            return;
        }
        if (
            !Number.isFinite(candidate.vehicle_year) ||
            candidate.vehicle_year < MIN_VEHICLE_YEAR ||
            candidate.vehicle_year > MAX_VEHICLE_YEAR
        ) {
            setError(`Vehicle year must be between ${MIN_VEHICLE_YEAR} and ${MAX_VEHICLE_YEAR}.`);
            setSuccess('');
            return;
        }

        setSavingVehicle(true);
        setError('');
        setSuccess('');
        try {
            const res = await fetch('/api/vehicles', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify(candidate),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(formatApiError(payload, 'Failed to add vehicle.'));
                return;
            }
            setSuccess('Vehicle added successfully.');

            // FIX: use the returned plate directly via runSearch — no stale state
            const addedPlate = payload?.plate_number || candidate.plate_number;
            if (addedPlate) {
                setPrefix(addedPlate.charAt(0));
                setPlate(addedPlate.slice(1));
                await runSearch(addedPlate);
            }
        } catch {
            setError('Failed to add vehicle.');
        } finally {
            setSavingVehicle(false);
        }
    };

    const handleUpdateVehicle = async () => {
        if (!vehicle?.vehicle_id) {
            setError('Search for a vehicle first, then update it.');
            return;
        }
        const candidate = buildVehiclePayload();
        if (
            !Number.isFinite(candidate.vehicle_year) ||
            candidate.vehicle_year < MIN_VEHICLE_YEAR ||
            candidate.vehicle_year > MAX_VEHICLE_YEAR
        ) {
            setError(`Vehicle year must be between ${MIN_VEHICLE_YEAR} and ${MAX_VEHICLE_YEAR}.`);
            setSuccess('');
            return;
        }

        setSavingVehicle(true);
        setError('');
        setSuccess('');
        try {
            const res = await fetch(`/api/vehicles/${vehicle.vehicle_id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify(candidate),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(payload?.message || 'Failed to update vehicle.');
                return;
            }
            setSuccess('Vehicle updated successfully.');
            // FIX: use runSearch directly with the current plate — no stale state
            await runSearch(`${prefix}${plate}`);
        } catch {
            setError('Failed to update vehicle.');
        } finally {
            setSavingVehicle(false);
        }
    };

    const handleDeleteVehicle = async () => {
        if (!vehicle?.vehicle_id) {
            setError('Search for a vehicle first, then delete it.');
            return;
        }

        setDeletingVehicle(true);
        setError('');
        setSuccess('');
        try {
            const res = await fetch(`/api/vehicles/${vehicle.vehicle_id}`, {
                method: 'DELETE',
                headers: { ...getAuthHeaders() },
            });
            if (!res.ok) {
                const payload = await res.json().catch(() => ({}));
                setError(payload?.message || 'Failed to delete vehicle.');
                return;
            }
            setSuccess('Vehicle deleted successfully.');
            setVehicle(null);
            setSearched(false);
        } catch {
            setError('Failed to delete vehicle.');
        } finally {
            setDeletingVehicle(false);
        }
    };

    const handleSearchByOwnerName = async (e) => {
        e.preventDefault();
        const q = String(ownerSearchName || '').trim();
        if (q.length < 2) {
            setError('Enter at least 2 characters for owner name search.');
            setSuccess('');
            return;
        }

        setOwnerSearchLoading(true);
        setError('');
        setSuccess('');
        try {
            const res = await fetch(`/api/vehicles/admin/by-owner?name=${encodeURIComponent(q)}`, {
                headers: { ...getAuthHeaders() },
            });
            const payload = await res.json().catch(() => ([]));
            if (!res.ok) {
                setError(formatApiError(payload, 'Failed to search vehicles by owner name.'));
                return;
            }
            const rows = Array.isArray(payload) ? payload : [];
            setOwnerSearchResults(rows);
            setSuccess(rows.length ? `Found ${rows.length} vehicle(s).` : 'No vehicles found for that owner name.');
        } catch {
            setError('Failed to search vehicles by owner name.');
        } finally {
            setOwnerSearchLoading(false);
        }
    };

    const handlePayTicket = async (ticketId) => {
        const plateLabel = vehicle?.plate_number || 'this vehicle';
        const confirmed = window.confirm(`Are you sure you want to pay for car ${plateLabel}?`);
        if (!confirmed) return;

        setPayingTicketId(ticketId);
        setError('');
        setSuccess('');
        try {
            const res = await fetch(`/api/payments/tickets/${ticketId}/pay`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify({ method: 'card', currency: 'USD' }),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(payload?.message || 'Payment failed.');
                return;
            }
            setSuccess('Payment completed successfully.');
            if (typeof payload?.account_balance !== 'undefined') {
                signIn({ ...auth, account_balance: payload.account_balance });
            }
            // FIX: call runSearch directly with current vehicle plate — not stale handleSearch
            await runSearch(vehicle.plate_number);
        } catch {
            setError('An error occurred while processing payment.');
        } finally {
            setPayingTicketId(null);
        }
    };

    const handleAddTicket = async (e) => {
        e.preventDefault();
        if (!vehicle?.vehicle_id) return;
        if (
            !newTicket.ticket_description.trim() ||
            !newTicket.ticket_location.trim() ||
            !newTicket.ticket_amount
        ) {
            setError('Please fill ticket description, location, and amount.');
            return;
        }

        setAddingTicket(true);
        setError('');
        setSuccess('');
        try {
            const res = await fetch('/api/tickets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify({
                    vehicle_id: vehicle.vehicle_id,
                    ticket_description: newTicket.ticket_description.trim(),
                    ticket_location: newTicket.ticket_location.trim(),
                    ticket_amount: Number(newTicket.ticket_amount),
                    ticket_status: 'unpaid',
                    ticket_due_date: newTicket.ticket_due_date || null,
                }),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(payload?.message || 'Failed to add ticket.');
                return;
            }
            setSuccess('Ticket added successfully.');
            setNewTicket({ ticket_description: '', ticket_location: '', ticket_amount: '', ticket_due_date: '' });
            // FIX: call runSearch directly with the current vehicle plate
            await runSearch(vehicle.plate_number);
        } catch {
            setError('Failed to add ticket.');
        } finally {
            setAddingTicket(false);
        }
    };

    const handleDeleteTicket = async (ticketId) => {
        setError('');
        setSuccess('');
        try {
            const res = await fetch(`/api/tickets/${ticketId}`, {
                method: 'DELETE',
                headers: { ...getAuthHeaders() },
            });
            if (!res.ok) {
                const payload = await res.json().catch(() => ({}));
                setError(payload?.message || 'Failed to delete ticket.');
                return;
            }
            setSuccess('Ticket deleted successfully.');
            // FIX: call runSearch directly with the current vehicle plate
            await runSearch(vehicle.plate_number);
        } catch {
            setError('Failed to delete ticket.');
        }
    };

    const { prefixPart: adminPlatePrefix, digitsPart: adminPlateDigits } = getAdminPlateParts();
    const ownerSearchQuery = String(ownerSearchName || '').trim();

    return (
        <Box>
            {/* Hero / search section */}
            <Box
                sx={{
                    textAlign: 'center',
                    py: { xs: 5, sm: 7 },
                    px: 2,
                    background: (theme) =>
                        `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.dark} 100%)`,
                    color: 'white',
                    borderRadius: 3,
                    mb: 3,
                }}
            >
                <DirectionsCarIcon sx={{ fontSize: { xs: 48, sm: 64 }, mb: 2, opacity: 0.9 }} />
                <Typography variant="h3" fontWeight="bold" gutterBottom sx={{ fontSize: { xs: '1.75rem', sm: '2.5rem' } }}>
                    {APP_NAME}
                </Typography>
                <Typography variant="h6" sx={{ mb: 1, opacity: 0.9, fontSize: { xs: '1rem', sm: '1.25rem' } }}>
                    Look up a vehicle by license plate
                </Typography>
                <Typography variant="body2" sx={{ mb: 3, opacity: 0.8, maxWidth: 520, mx: 'auto' }}>
                    Choose the plate letter, type the numbers (up to 7), then search. Results and tickets appear below.
                </Typography>

                <Paper
                    elevation={4}
                    sx={{
                        p: { xs: 2, sm: 2.5 },
                        maxWidth: 560,
                        mx: 'auto',
                        textAlign: 'left',
                        borderRadius: 2,
                    }}
                >
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5 }}>
                        Plate lookup
                    </Typography>
                    <Box
                        component="form"
                        onSubmit={handleSearch}
                        sx={{
                            display: 'flex',
                            flexDirection: { xs: 'column', sm: 'row' },
                            alignItems: { xs: 'stretch', sm: 'flex-start' },
                            gap: 1.5,
                        }}
                    >
                        <Stack spacing={0.5} sx={{ width: { xs: '100%', sm: 'auto' } }}>
                            <InputLabel
                                shrink
                                sx={{ position: 'static', transform: 'none', typography: 'caption', color: 'text.secondary' }}
                            >
                                Letter prefix
                            </InputLabel>
                            <Select
                                value={prefix}
                                onChange={(e) => setPrefix(e.target.value)}
                                size="medium"
                                displayEmpty
                                sx={{ minWidth: { xs: '100%', sm: 88 }, height: 56 }}
                            >
                                {PLATE_PREFIXES.map((p) => (
                                    <MenuItem key={p} value={p} sx={{ fontWeight: 'bold' }}>
                                        {p}
                                    </MenuItem>
                                ))}
                            </Select>
                        </Stack>

                        <TextField
                            label="Plate numbers"
                            value={plate}
                            onChange={handlePlateChange}
                            placeholder="e.g. 1234567"
                            size="medium"
                            required
                            fullWidth
                            inputProps={{
                                minLength: 1,
                                maxLength: 7,
                                inputMode: 'numeric',
                                'aria-describedby': 'plate-hint',
                            }}
                            helperText={plate ? `${plate.length} of 7 digits` : 'Digits only, up to 7'}
                            FormHelperTextProps={{ id: 'plate-hint' }}
                            sx={{
                                flex: 1,
                                minWidth: 0,
                                input: { letterSpacing: 2, fontVariantNumeric: 'tabular-nums' },
                            }}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon color="action" />
                                    </InputAdornment>
                                ),
                            }}
                        />

                        <Button
                            type="submit"
                            variant="contained"
                            size="large"
                            color="primary"
                            disabled={loading || plate.length === 0}
                            sx={{
                                px: 3,
                                fontWeight: 'bold',
                                height: 56,
                                flexShrink: 0,
                                alignSelf: { xs: 'stretch', sm: 'flex-end' },
                            }}
                        >
                            {loading ? <CircularProgress size={24} color="inherit" /> : 'Search'}
                        </Button>
                    </Box>

                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5 }}>
                        <Button
                            component="label"
                            variant="outlined"
                            startIcon={<UploadFileIcon />}
                            disabled={uploadingPhoto || ocrLoading}
                        >
                            {uploadingPhoto ? 'Detecting from image…' : 'Upload photo'}
                            <input hidden type="file" accept="image/*" onChange={handlePhotoUpload} />
                        </Button>

                        {!cameraOpen ? (
                            <Button variant="outlined" onClick={openCamera} startIcon={<CameraAltIcon />}>
                                Detect plate from camera
                            </Button>
                        ) : (
                            <>
                                <Button
                                    variant="contained"
                                    onClick={handleDetectPlateFromCamera}
                                    disabled={ocrLoading}
                                    startIcon={<CameraAltIcon />}
                                >
                                    {ocrLoading ? 'Detecting…' : 'Capture & Detect'}
                                </Button>
                                <Button variant="outlined" color="inherit" onClick={stopCamera} disabled={ocrLoading}>
                                    Close camera
                                </Button>
                            </>
                        )}
                    </Stack>

                    {cameraOpen && (
                        <Box sx={{ mt: 1.5, borderRadius: 1, overflow: 'hidden', border: '1px solid #e0e0e0' }}>
                            <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                muted
                                style={{ width: '100%', maxHeight: 280, objectFit: 'cover', display: 'block' }}
                            />
                        </Box>
                    )}

                    {ocrError && (
                        <Alert severity="warning" sx={{ mt: 1.5 }}>
                            {ocrError}
                        </Alert>
                    )}
                </Paper>
            </Box>

            <HomeAlerts
                error={error}
                success={success}
                clearError={() => setError('')}
                clearSuccess={() => setSuccess('')}
            />

            {/* Admin tools */}
            {isAdmin && (
                <Accordion defaultExpanded sx={{ mb: 4 }}>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Box
                            sx={{
                                display: 'flex',
                                flexDirection: { xs: 'column', sm: 'row' },
                                alignItems: { sm: 'center' },
                                gap: 0.5,
                            }}
                        >
                            <Typography fontWeight={600}>Admin tools</Typography>
                            <Typography variant="body2" color="text.secondary">
                                Add / update / delete vehicles, search by owner name
                            </Typography>
                        </Box>
                    </AccordionSummary>
                    <AccordionDetails sx={{ px: { xs: 1, sm: 2 } }}>
                        <Paper variant="outlined" sx={{ p: 2 }}>
                            <Typography variant="subtitle1" sx={{ mb: 1 }}>
                                Vehicle management
                            </Typography>
                            <Box component="form" onSubmit={handleAddVehicle}>
                                <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ mb: 1 }}>
                                    <Stack direction="row" spacing={1}>
                                        <TextField
                                            size="small"
                                            select
                                            label="Prefix"
                                            value={adminPlatePrefix}
                                            onChange={(e) => handleAdminPlatePrefixChange(e.target.value)}
                                            sx={{ minWidth: 100 }}
                                        >
                                            {PLATE_PREFIXES.map((p) => (
                                                <MenuItem key={p} value={p}>
                                                    {p}
                                                </MenuItem>
                                            ))}
                                        </TextField>
                                        <TextField
                                            size="small"
                                            label="Plate Digits"
                                            value={adminPlateDigits}
                                            onChange={(e) => handleAdminPlateDigitsChange(e.target.value)}
                                            inputProps={{ inputMode: 'numeric', maxLength: 7 }}
                                        />
                                    </Stack>
                                    <TextField
                                        size="small"
                                        label="Make"
                                        value={vehicleForm.vehicle_make}
                                        onChange={(e) => handleVehicleField('vehicle_make', e.target.value)}
                                    />
                                    <TextField
                                        size="small"
                                        label="Year"
                                        type="text"
                                        value={vehicleForm.vehicle_year}
                                        onChange={(e) => handleVehicleYearChange(e.target.value)}
                                        inputProps={{ inputMode: 'numeric', maxLength: 4, 'aria-label': 'Vehicle year' }}
                                        placeholder="e.g. 2011"
                                        helperText={`${MIN_VEHICLE_YEAR}–${MAX_VEHICLE_YEAR}`}
                                    />
                                    <TextField
                                        size="small"
                                        label="Color"
                                        value={vehicleForm.vehicle_color}
                                        onChange={(e) => handleVehicleField('vehicle_color', e.target.value)}
                                    />
                                </Stack>
                                <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ mb: 1 }}>
                                    <TextField
                                        size="small"
                                        label="Registration Status"
                                        value={vehicleForm.vehicle_registration_status}
                                        onChange={(e) => handleVehicleField('vehicle_registration_status', e.target.value)}
                                    />
                                    <TextField
                                        size="small"
                                        label="Owner Name"
                                        value={vehicleForm.vehicle_owner_name}
                                        onChange={(e) => handleVehicleField('vehicle_owner_name', e.target.value)}
                                    />
                                    <TextField
                                        size="small"
                                        label="Owner Number"
                                        value={vehicleForm.vehicle_owner_number}
                                        onChange={(e) =>
                                            handleVehicleField('vehicle_owner_number', e.target.value.replace(/\D/g, ''))
                                        }
                                    />
                                    <TextField
                                        size="small"
                                        label="Locked"
                                        select
                                        value={vehicleForm.is_locked ? 'yes' : 'no'}
                                        onChange={(e) => handleVehicleField('is_locked', e.target.value === 'yes')}
                                    >
                                        <MenuItem value="no">No</MenuItem>
                                        <MenuItem value="yes">Yes</MenuItem>
                                    </TextField>
                                </Stack>
                                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} flexWrap="wrap">
                                    <Button type="submit" variant="contained" disabled={savingVehicle}>
                                        {savingVehicle ? 'Saving...' : 'Add Vehicle'}
                                    </Button>
                                    <Button
                                        variant="outlined"
                                        onClick={handleUpdateVehicle}
                                        disabled={savingVehicle || !vehicle?.vehicle_id}
                                    >
                                        Update Current
                                    </Button>
                                    <Button
                                        variant="outlined"
                                        color="error"
                                        onClick={handleDeleteVehicle}
                                        disabled={deletingVehicle || !vehicle?.vehicle_id}
                                    >
                                        {deletingVehicle ? 'Deleting...' : 'Delete Current'}
                                    </Button>
                                </Stack>
                            </Box>

                            <Divider sx={{ my: 2 }} />

                            <Typography variant="subtitle1" sx={{ mb: 1 }}>
                                Search by owner name
                            </Typography>
                            <Box component="form" onSubmit={handleSearchByOwnerName}>
                                <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ mb: 1 }}>
                                    <TextField
                                        size="small"
                                        label="Owner Name"
                                        value={ownerSearchName}
                                        onChange={(e) => setOwnerSearchName(e.target.value)}
                                        inputProps={{ minLength: 2 }}
                                        helperText={
                                            ownerSearchQuery && ownerSearchQuery.length < 2
                                                ? 'Enter at least 2 characters'
                                                : ' '
                                        }
                                        sx={{ minWidth: { xs: '100%', md: 260 } }}
                                        fullWidth
                                    />
                                    <Button
                                        type="submit"
                                        variant="outlined"
                                        disabled={ownerSearchLoading || ownerSearchQuery.length < 2}
                                    >
                                        {ownerSearchLoading ? 'Searching...' : 'Search by Name'}
                                    </Button>
                                </Stack>
                            </Box>

                            {ownerSearchResults.length > 0 && (
                                <Table size="small" sx={{ mt: 1 }}>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Plate</TableCell>
                                            <TableCell>Make</TableCell>
                                            <TableCell>Owner</TableCell>
                                            <TableCell>Status</TableCell>
                                            <TableCell>Locked</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {ownerSearchResults.map((row) => (
                                            <TableRow key={`owner-search-${row.vehicle_id}`}>
                                                <TableCell>{row.plate_number}</TableCell>
                                                <TableCell>{row.vehicle_make}</TableCell>
                                                <TableCell>{row.vehicle_owner_name}</TableCell>
                                                <TableCell>{row.vehicle_registration_status}</TableCell>
                                                <TableCell>{row.is_locked ? 'Yes' : 'No'}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                        </Paper>
                    </AccordionDetails>
                </Accordion>
            )}

            {/* Search results */}
            <Paper
                variant="outlined"
                sx={{
                    p: { xs: 2, sm: 3 },
                    mb: 4,
                    borderStyle: searched ? 'solid' : 'dashed',
                    borderColor: searched ? 'divider' : 'action.disabledBackground',
                }}
            >
                <Typography variant="h6" fontWeight={600} gutterBottom>
                    Search results
                </Typography>

                {!searched ? (
                    <EmptyState
                        message="Use the search above, then your vehicle, owner details, and tickets will show here."
                        minHeight={80}
                    />
                ) : loading ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                        <CircularProgress />
                    </Box>
                ) : vehicle ? (
                    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, bgcolor: 'background.default' }}>
                        {/* Vehicle Header */}
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                            <DirectionsCarIcon color="primary" />
                            <Typography variant="h6" fontWeight="bold">
                                {vehicle.plate_number} — {vehicle.vehicle_make} ({vehicle.vehicle_year})
                            </Typography>
                            <Chip
                                label={vehicle.vehicle_registration_status}
                                size="small"
                                color={
                                    vehicle.vehicle_registration_status === 'Registered'
                                        ? 'success'
                                        : vehicle.vehicle_registration_status === 'Expired'
                                        ? 'warning'
                                        : vehicle.vehicle_registration_status === 'Suspended'
                                        ? 'error'
                                        : 'default'
                                }
                                sx={{ ml: 'auto' }}
                            />
                        </Box>

                        <Divider sx={{ mb: 2 }} />

                        {/* Vehicle & Owner Table */}
                        <Table size="small">
                            <TableHead>
                                <TableRow sx={{ bgcolor: 'grey.100' }}>
                                    <TableCell colSpan={2}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                            <DirectionsCarIcon fontSize="small" />
                                            <strong>Vehicle Information</strong>
                                        </Box>
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold', width: '35%' }}>Plate Number</TableCell>
                                    <TableCell>{vehicle.plate_number}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Make</TableCell>
                                    <TableCell>{vehicle.vehicle_make}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Year</TableCell>
                                    <TableCell>{vehicle.vehicle_year}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Color</TableCell>
                                    <TableCell>{vehicle.vehicle_color}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Registration</TableCell>
                                    <TableCell>{vehicle.vehicle_registration_status}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Vehicle Owner Number</TableCell>
                                    <TableCell>{vehicle.vehicle_owner_number || '-'}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Locked</TableCell>
                                    <TableCell>{vehicle.is_locked ? 'Yes' : 'No'}</TableCell>
                                </TableRow>
                            </TableBody>

                            <TableHead>
                                <TableRow sx={{ bgcolor: 'grey.100' }}>
                                    <TableCell colSpan={2}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                            <PersonIcon fontSize="small" />
                                            <strong>Owner Information</strong>
                                        </Box>
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold', width: '35%' }}>Owner ID</TableCell>
                                    <TableCell>{vehicle.vehicle_owner_id}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Full Name</TableCell>
                                    <TableCell>{vehicle.vehicle_owner_name}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 'bold' }}>Owner Phone Number</TableCell>
                                    <TableCell>{vehicle.vehicle_owner_number || '-'}</TableCell>
                                </TableRow>
                            </TableBody>
                        </Table>

                        <Divider sx={{ my: 2 }} />
                        <Typography variant="h6" sx={{ mb: 1 }}>
                            Ticket & Payment Status
                        </Typography>

                        {isAdmin && (
                            <Box component="form" onSubmit={handleAddTicket} sx={{ mb: 2 }}>
                                <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
                                    <TextField
                                        size="small"
                                        label="Description"
                                        value={newTicket.ticket_description}
                                        onChange={(e) =>
                                            setNewTicket((prev) => ({ ...prev, ticket_description: e.target.value }))
                                        }
                                        fullWidth
                                    />
                                    <TextField
                                        size="small"
                                        label="Location"
                                        value={newTicket.ticket_location}
                                        onChange={(e) =>
                                            setNewTicket((prev) => ({ ...prev, ticket_location: e.target.value }))
                                        }
                                        fullWidth
                                    />
                                    <TextField
                                        size="small"
                                        label="Amount"
                                        type="number"
                                        value={newTicket.ticket_amount}
                                        onChange={(e) =>
                                            setNewTicket((prev) => ({ ...prev, ticket_amount: e.target.value }))
                                        }
                                        sx={{ minWidth: 120 }}
                                    />
                                    <TextField
                                        size="small"
                                        label="Due Date"
                                        type="date"
                                        value={newTicket.ticket_due_date}
                                        onChange={(e) =>
                                            setNewTicket((prev) => ({ ...prev, ticket_due_date: e.target.value }))
                                        }
                                        InputLabelProps={{ shrink: true }}
                                        sx={{ minWidth: 170 }}
                                    />
                                    <Button type="submit" variant="contained" disabled={addingTicket}>
                                        {addingTicket ? 'Adding...' : 'Add Ticket'}
                                    </Button>
                                </Stack>
                            </Box>
                        )}

                        {vehicle.tickets?.length ? (
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        <TableCell>ID</TableCell>
                                        <TableCell>Description</TableCell>
                                        <TableCell>Location</TableCell>
                                        <TableCell>Amount</TableCell>
                                        <TableCell>Status</TableCell>
                                        <TableCell>Action</TableCell>
                                        {isAdmin && <TableCell>Admin</TableCell>}
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {vehicle.tickets.map((ticket) => (
                                        <TableRow key={ticket.ticket_id}>
                                            <TableCell>{ticket.ticket_id}</TableCell>
                                            <TableCell>{ticket.ticket_description}</TableCell>
                                            <TableCell>{ticket.ticket_location}</TableCell>
                                            <TableCell>${ticket.ticket_amount}</TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={ticket.ticket_status}
                                                    size="small"
                                                    color={ticket.ticket_status === 'paid' ? 'success' : 'warning'}
                                                />
                                            </TableCell>
                                            <TableCell>
                                                {ticket.ticket_status === 'paid' ? (
                                                    <Typography variant="body2" color="text.secondary">
                                                        Paid
                                                    </Typography>
                                                ) : (
                                                    <Button
                                                        variant="contained"
                                                        size="small"
                                                        onClick={() => handlePayTicket(ticket.ticket_id)}
                                                        disabled={payingTicketId === ticket.ticket_id}
                                                    >
                                                        {payingTicketId === ticket.ticket_id ? 'Processing...' : 'Pay Now'}
                                                    </Button>
                                                )}
                                            </TableCell>
                                            {isAdmin && (
                                                <TableCell>
                                                    <Button
                                                        variant="outlined"
                                                        color="error"
                                                        size="small"
                                                        onClick={() => handleDeleteTicket(ticket.ticket_id)}
                                                    >
                                                        Delete
                                                    </Button>
                                                </TableCell>
                                            )}
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        ) : (
                            <Typography color="text.secondary">No tickets found for this vehicle.</Typography>
                        )}
                    </Paper>
                ) : (
                    <EmptyState
                        message={
                            error
                                ? 'Fix the issue in the alert above and search again.'
                                : 'No vehicle loaded for this search.'
                        }
                        minHeight={80}
                    />
                )}
            </Paper>

            <HomeFeaturesSection features={homeFeatureCards} />
        </Box>
    );
};

export default Home;