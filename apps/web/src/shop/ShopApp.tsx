import { useState } from 'react';
import { copy } from '../copy';
import { PRODUCTS, SHOP_NAME } from './catalog';
import { CatalogPage } from './pages/CatalogPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrderPage } from './pages/OrderPage';
import type { CartItem, ShopApi } from './types';

type View = { page: 'catalog' } | { page: 'checkout' } | { page: 'order'; orderId: string; code: string; stationName: string };

/** The sample shop (PRD §8.2): catalog → checkout with LOKTA Station Pickup → order with a simulated journey. */
export function ShopApp({ api }: { api: ShopApi }) {
  const [view, setView] = useState<View>({ page: 'catalog' });
  const [qty, setQty] = useState<Record<string, number>>({});

  const cart: CartItem[] = PRODUCTS.filter((p) => qty[p.id]).map((p) => ({ productId: p.id, name: p.name, price: p.price, qty: qty[p.id]! }));
  const add = (id: string) => setQty((q) => ({ ...q, [id]: (q[id] ?? 0) + 1 }));

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{SHOP_NAME}</h1>
            <p className="text-xs text-slate-500">{copy.shop.tagline}</p>
          </div>
          <span className="text-sm text-slate-600">
            {copy.shop.cart}: {cart.reduce((n, i) => n + i.qty, 0)}
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">
        {view.page === 'catalog' && <CatalogPage cart={cart} onAdd={add} onCheckout={() => setView({ page: 'checkout' })} />}
        {view.page === 'checkout' && (
          <CheckoutPage
            api={api}
            cart={cart}
            onBack={() => setView({ page: 'catalog' })}
            onPlaced={(order) => {
              setQty({});
              setView({ page: 'order', ...order });
            }}
          />
        )}
        {view.page === 'order' && (
          <OrderPage api={api} orderId={view.orderId} code={view.code} stationName={view.stationName} onNew={() => setView({ page: 'catalog' })} />
        )}
      </main>
    </div>
  );
}
