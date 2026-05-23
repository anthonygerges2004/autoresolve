import SearchIcon from '@mui/icons-material/Search';
import SpeedIcon from '@mui/icons-material/Speed';
import SecurityIcon from '@mui/icons-material/Security';
import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import { APP_NAME } from '../../../constants';

export const homeFeatureCards = [
  {
    icon: <SearchIcon fontSize="large" color="primary" />,
    title: APP_NAME,
    description: 'Enter a license plate and get owner and vehicle details in seconds.',
  },
  {
    icon: <AssignmentIndIcon fontSize="large" color="primary" />,
    title: 'Owner Details',
    description: 'Access registered owner name, contact info, and vehicle details.',
  },
  {
    icon: <SecurityIcon fontSize="large" color="primary" />,
    title: 'Secure & Reliable',
    description: 'All searches are logged and only accessible to authorized users.',
  },
  {
    icon: <SpeedIcon fontSize="large" color="primary" />,
    title: 'Fast Results',
    description: 'Our database is always up to date for accurate, real-time results.',
  },
];

export function useHomePage() {
  return { homeFeatureCards };
}

export default useHomePage;
