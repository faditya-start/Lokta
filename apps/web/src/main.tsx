import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { createLoktaClient } from './lib/supabase';
import { createSupabaseShopApi } from './shop/shopApi';
import { ShopApp } from './shop/ShopApp';

// /shop is the sample shop (PRD §8.2); everything else is the simulator or the admin dashboard
const isShop = window.location.pathname.startsWith('/shop');

createRoot(document.getElementById('root')!).render(
  <StrictMode>{isShop ? <ShopApp api={createSupabaseShopApi(createLoktaClient())} /> : <App />}</StrictMode>,
);
