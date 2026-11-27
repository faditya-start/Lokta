import { copy } from '../../copy';
import { PRODUCTS, rupiah } from '../catalog';
import type { CartItem } from '../types';

type Props = { cart: CartItem[]; onAdd: (productId: string) => void; onCheckout: () => void };

export function CatalogPage({ cart, onAdd, onCheckout }: Props) {
  return (
    <section className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {PRODUCTS.map((p) => (
          <article key={p.id} className="flex items-center justify-between rounded-xl bg-white p-4 shadow-sm">
            <div>
              <h2 className="font-semibold text-slate-900">{p.name}</h2>
              <p className="text-slate-600">{rupiah(p.price)}</p>
            </div>
            <button
              aria-label={copy.shop.add(p.name)}
              onClick={() => onAdd(p.id)}
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white"
            >
              +
            </button>
          </article>
        ))}
      </div>
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="mb-2 font-semibold text-slate-900">{copy.shop.cart}</h2>
        {cart.length === 0 ? (
          <p className="text-slate-500">{copy.shop.empty}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {cart.map((i) => (
              <li key={i.productId} className="flex justify-between">
                <span>{i.name} × {i.qty}</span>
                <span>{rupiah(i.price * i.qty)}</span>
              </li>
            ))}
          </ul>
        )}
        <button
          disabled={cart.length === 0}
          onClick={onCheckout}
          className="mt-4 w-full rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-40"
        >
          {copy.shop.checkout}
        </button>
      </div>
    </section>
  );
}
