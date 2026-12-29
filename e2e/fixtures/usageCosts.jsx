// Test-only entry point; production uses the /admin/usage route inside AdminShell.
import React from 'react';
import { createRoot } from 'react-dom/client';
import UsageCosts from '@/pages/admin/UsageCosts';
import '@/index.css';
createRoot(document.getElementById('root')).render(<UsageCosts />);
