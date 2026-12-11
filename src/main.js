import './styles/clinic.css';
import { mountHospitalApp } from './ui/clinicApp.js';

if (typeof document !== 'undefined') {
  mountHospitalApp({ doc: document });
}
