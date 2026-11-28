import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ConfigMissing, isConfigured } from './components/ConfigMissing';
import { createLoktaClient } from './lib/supabase';
import { createSupabaseShopApi } from './shop/shopApi';
import { ShopApp } from './shop/ShopApp';

// without the Supabase key every screen would crash on start: say how to fix it instead
const configured = isConfigured({
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
});
// /shop is the sample shop (PRD §8.2); everything else is the simulator or the admin dashboard
const isShop = window.location.pathname.startsWith('/shop');
// one client per page (StrictMode renders twice)
const shopApi = configured && isShop ? createSupabaseShopApi(createLoktaClient()) : null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>{!configured ? <ConfigMissing /> : shopApi ? <ShopApp api={shopApi} /> : <App />}</StrictMode>,
);
