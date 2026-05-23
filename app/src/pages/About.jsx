import {
    Box,
    Button,
    Card,
    CardContent,
    Divider,
    Grid,
    Stack,
    Typography,
} from '@mui/material';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import { APP_NAME, APP_TAGLINE } from '../constants.js';
import EmailIcon from '@mui/icons-material/Email';
import PhoneIcon from '@mui/icons-material/Phone';
import LocationOnIcon from '@mui/icons-material/LocationOn';

const contacts = [
    { icon: <EmailIcon color="primary" />, label: 'Admin Email', value: 'anthonygerges9@gmail.com' },
    { icon: <PhoneIcon color="primary" />, label: 'Phone', value: '+961 71 085 791' },
    { icon: <LocationOnIcon color="primary" />, label: 'Location', value: 'Batroun, Lebanon' },
];

const About = () => {
    return (
        <Box sx={{ maxWidth: 1050, mx: 'auto', px: { xs: 1, md: 2 }, pb: 2 }}>
            <Card
                elevation={0}
                sx={{
                    border: 1,
                    borderColor: 'divider',
                    mb: 4,
                    background: (theme) =>
                        `linear-gradient(180deg, ${theme.palette.primary.main}12 0%, ${theme.palette.background.paper} 90%)`,
                }}
            >
                <CardContent sx={{ textAlign: 'center', py: { xs: 4, md: 6 } }}>
                    <DirectionsCarIcon sx={{ fontSize: 56, color: 'primary.main', mb: 1 }} />
                    <Typography variant="h4" fontWeight={700} gutterBottom>
                        About {APP_NAME}
                    </Typography>
                    <Typography variant="body1" color="text.secondary" maxWidth={720} mx="auto">
                        {APP_TAGLINE}. {APP_NAME} lets authorized users search for vehicle owner
                        information by license plate, manage tickets, and pay from an account balance,
                        with admin tools for oversight.
                    </Typography>
                </CardContent>
            </Card>

            <Box sx={{ mb: 4 }}>
                <Typography variant="h5" fontWeight={700} mb={2}>
                    How to Use
                </Typography>
                <Grid container spacing={2}>
                    {[
                        { step: '1', text: 'Log in to your account.' },
                        { step: '2', text: 'Go to Home and enter a license plate number in the search box.' },
                        { step: '3', text: 'Click Search to retrieve vehicle and owner details.' },
                        { step: '4', text: 'Review tickets and complete payments when needed.' },
                    ].map(({ step, text }) => (
                        <Grid size={{ xs: 12, sm: 6 }} key={step}>
                            <Card elevation={0} sx={{ border: 1, borderColor: 'divider', height: '100%' }}>
                                <CardContent>
                                    <Stack direction="row" spacing={1.5} alignItems="flex-start">
                                        <Box
                                            sx={{
                                                width: 34,
                                                height: 34,
                                                borderRadius: '50%',
                                                backgroundColor: 'primary.main',
                                                color: 'white',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                fontWeight: 'bold',
                                                flexShrink: 0,
                                            }}
                                        >
                                            {step}
                                        </Box>
                                        <Typography variant="body2">{text}</Typography>
                                    </Stack>
                                </CardContent>
                            </Card>
                        </Grid>
                    ))}
                </Grid>
            </Box>

            <Divider sx={{ mb: 3 }} />

            <Typography variant="h5" fontWeight={700} mb={2}>
                Contact Us
            </Typography>
            <Button
                variant="contained"
                startIcon={<EmailIcon />}
                href="mailto:anthonygerges9@gmail.com?subject=Autoresolve%20Support"
                sx={{ mb: 2.5 }}
            >
                Email Admin
            </Button>
            <Grid container spacing={2}>
                {contacts.map(({ icon, label, value }) => (
                    <Grid size={{ xs: 12, sm: 4 }} key={label}>
                        <Card elevation={0} sx={{ border: 1, borderColor: 'divider', height: '100%' }}>
                            <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                                {icon}
                                <Box>
                                    <Typography variant="caption" color="text.secondary">
                                        {label}
                                    </Typography>
                                    <Typography variant="body1" fontWeight={600}>
                                        {value}
                                    </Typography>
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>
                ))}
            </Grid>
        </Box>
    );
};

export default About;