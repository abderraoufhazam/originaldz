import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getLocale } from '@/lib/locale';
import { getDictionary, t } from '@/lib/i18n';
import { getSupabase } from '@/lib/supabase';
import { WILAYAS } from '@/lib/geo';
import { formatPrice } from '@/lib/format';
import { firstImage, productDescription, productTitle } from '@/lib/product';
import type { Product, Testimonial } from '@/lib/types';
import OrderForm from '@/components/order-form';
import ShareButton from '@/components/share-button';
import Gallery from '@/components/gallery';
import ProductCard from '@/components/product-card';
import { submitReview } from '@/app/admin/actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  let title = 'originaldz';
  try {
    const sb = getSupabase();
    const { data } = await sb.from('products').select('*').eq('slug', params.slug).single();
    if (data) title = productTitle(data as Product, 'ar');
  } catch {
    /* ignore */
  }
  return { title, alternates: { canonical: `/products/${params.slug}` } };
}

function ratingText(p: Testimonial, locale: 'ar' | 'en' | 'fr') {
  return locale === 'ar' ? p.text_ar : locale === 'fr' ? p.text_fr : p.text_en;
}

function TrustBadge({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
      <span className="text-lg leading-none">{icon}</span>
      <span className="text-xs font-semibold text-slate-700">{children}</span>
    </div>
  );
}

export default async function ProductPage({ params }: { params: { slug: string } }) {
  const locale = getLocale();
  const dict = getDictionary(locale);

  let product: Product | null = null;
  let testimonials: Testimonial[] = [];
  let related: Product[] = [];
  let bestSeller = false;
  try {
    const sb = getSupabase();
    const { data } = await sb.from('products').select('*').eq('slug', params.slug).eq('active', true).single();
    if (data) {
      product = data as Product;
      const [rev, rel, ord] = await Promise.all([
        sb.from('testimonials').select('*').eq('product_id', product.id).eq('active', true).order('created_at', { ascending: false }),
        product.category
          ? sb.from('products').select('*').eq('category', product.category).neq('id', product.id).eq('active', true).limit(4)
          : Promise.resolve({ data: [] as Product[] }),
        sb.from('orders').select('product_id'),
      ]);
      testimonials = (rev.data as Testimonial[]) ?? [];
      related = (rel.data as Product[]) ?? [];
      const counts: Record<string, number> = {};
      for (const r of (ord.data ?? []) as { product_id: string | null }[]) {
        if (r.product_id) counts[r.product_id] = (counts[r.product_id] ?? 0) + 1;
      }
      const top = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([id]) => id);
      bestSeller = top.includes(product.id);
    }
  } catch {
    product = null;
  }

  if (!product) notFound();

  const title = productTitle(product, locale);
  const desc = productDescription(product, locale);
  const images = product.images?.length ? product.images : ['/placeholder.svg'];
  const out = product.stock <= 0;
  const lowStock = !out && product.stock <= 5;
  const onSale = Boolean(product.compare_at_price && product.compare_at_price > product.price);
  const save = onSale ? product.compare_at_price! - product.price : 0;
  const avgRating = testimonials.length
    ? Math.round(testimonials.reduce((s, r) => s + r.rating, 0) / testimonials.length)
    : 0;

  return (
    <div>
      <div className="mx-auto max-w-6xl px-4 py-8">
        {/* Breadcrumb */}
        <nav className="mb-6 text-sm text-slate-500">
          <a href="/" className="hover:text-brand-700">{t(dict, 'nav.home')}</a>
          <span className="mx-2">/</span>
          <a href="/products" className="hover:text-brand-700">{t(dict, 'nav.products')}</a>
          <span className="mx-2">/</span>
          <span className="text-slate-700">{title}</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-2">
          {/* Gallery column */}
          <div>
            <div className="lg:sticky lg:top-24">
              <Gallery images={images} alt={title} />
              <div className="mt-4 grid grid-cols-3 gap-2">
                <TrustBadge icon="💵">{t(dict, 'common.cod')}</TrustBadge>
                <TrustBadge icon="🚚">World Express</TrustBadge>
                <TrustBadge icon="↩️">{t(dict, 'form.weCall')}</TrustBadge>
              </div>
              {product.video_url ? (
                <video
                  src={product.video_url}
                  controls
                  className="mt-4 w-full rounded-2xl border border-slate-200 bg-black"
                />
              ) : null}
            </div>
          </div>

          {/* Info + order form column */}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {product.category ? (
                <span className="inline-block rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand-800">
                  {product.category}
                </span>
              ) : null}
              {bestSeller ? (
                <span className="inline-block rounded-full bg-amber-500 px-3 py-1 text-xs font-extrabold text-white">
                  🔥 الأكثر مبيعًا
                </span>
              ) : null}
            </div>

            <h1 className="mt-2 text-2xl font-extrabold text-slate-900 md:text-3xl">{title}</h1>

            <div className="mt-3 flex items-center gap-3">
              {avgRating > 0 ? (
                <span className="text-sm text-amber-500">
                  {'★'.repeat(avgRating)}
                  {'☆'.repeat(5 - avgRating)}
                </span>
              ) : null}
              {testimonials.length > 0 ? (
                <span className="text-sm text-slate-500">
                  {testimonials.length} {t(dict, 'product.reviews')}
                </span>
              ) : null}
            </div>

            {/* Price block */}
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <span className="text-4xl font-extrabold text-brand-800">{formatPrice(product.price, locale)}</span>
              {onSale ? (
                <>
                  <span className="text-xl text-slate-400 line-through">
                    {formatPrice(product.compare_at_price!, locale)}
                  </span>
                  <span className="rounded-full bg-accent-500 px-3 py-1 text-sm font-extrabold text-white">
                    −{Math.round((save / product.compare_at_price!) * 100)}%
                  </span>
                </>
              ) : null}
            </div>
            {onSale ? (
              <p className="mt-1 text-sm font-semibold text-accent-600">
                {t(dict, 'product.youSave', { n: formatPrice(save, locale) })}
              </p>
            ) : null}

            {/* Stock */}
            <div className="mt-4">
              {out ? (
                <span className="inline-block rounded-xl bg-slate-200 px-4 py-2 font-bold text-slate-700">
                  {t(dict, 'product.outOfStock')}
                </span>
              ) : lowStock ? (
                <span className="inline-block rounded-xl bg-red-50 px-4 py-2 text-sm font-bold text-red-600">
                  🔥 {t(dict, 'product.stockLeft', { n: product.stock })}
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-green-700">
                  <span className="h-2 w-2 rounded-full bg-green-500" />
                  {t(dict, 'common.cod')}
                </span>
              )}
            </div>

            {/* Bundle */}
            {product.bundle_min > 0 && product.bundle_discount > 0 ? (
              <div className="mt-4 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800">
                🎉 {t(dict, 'product.bundleNote', { p: product.bundle_discount, n: product.bundle_min })}
              </div>
            ) : null}

            {/* Description */}
            {desc ? (
              <div className="mt-5">
                <h2 className="text-lg font-bold text-slate-900">{t(dict, 'product.description')}</h2>
                <p className="mt-2 line-clamp-3 whitespace-pre-line leading-relaxed text-slate-600">{desc}</p>
              </div>
            ) : null}

            {/* Order form */}
            <div className="mt-6">
              {!out ? (
                <OrderForm product={product} wilayas={WILAYAS} locale={locale} />
              ) : (
                <div className="rounded-2xl border border-slate-200 p-6 text-center font-semibold text-slate-500">
                  {t(dict, 'product.outOfStock')}
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between">
              <ShareButton locale={locale} title={title} />
              <div className="flex items-center gap-2">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(`https://www.originaldz.online/products/${params.slug}`)}`}
                  alt="QR"
                  className="h-14 w-14 rounded-lg border border-slate-200"
                />
                <span className="text-xs font-semibold text-slate-500">امسح للطلب 📱</span>
              </div>
            </div>
          </div>
        </div>

        {/* Full description & usage */}
        {desc ? (
          <section className="mt-12">
            <div className="rounded-3xl border border-brand-100 bg-white p-6 shadow-soft md:p-8">
              <div className="flex items-center gap-2">
                <span className="h-1 w-8 rounded-full bg-copper-gradient" />
                <h2 className="font-display text-xl font-extrabold text-ink-900">
                  {locale === 'ar' ? 'الشرح وطريقة الاستخدام' : locale === 'fr' ? "Explication et mode d'emploi" : 'How it works & how to use'}
                </h2>
              </div>
              <div className="mt-5 grid gap-6 lg:grid-cols-2">
                <div className="whitespace-pre-line leading-relaxed text-slate-600">{desc}</div>
                {images.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3">
                    {images.map((img, i) => (
                      <img
                        key={i}
                        src={img}
                        alt={title}
                        className="aspect-square w-full rounded-2xl border border-slate-100 object-cover"
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {/* Reviews */}
        <section className="mt-12">
          <h2 className="text-xl font-extrabold text-slate-900">{t(dict, 'product.reviews')}</h2>
          {testimonials.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">{t(dict, 'home.noProducts')}</p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {testimonials.map((r) => (
                <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{r.customer_name}</span>
                    <span className="text-sm text-amber-500">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{ratingText(r, locale)}</p>
                </div>
              ))}
            </div>
          )}

          <form action={submitReview} className="mt-6 max-w-lg rounded-2xl border border-slate-200 bg-white p-5">
            <input type="hidden" name="product_id" value={product.id} />
            <h3 className="font-bold text-slate-900">أضف تقييمك</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input
                name="customer_name"
                placeholder="اسمك"
                required
                className="rounded-xl border border-slate-300 px-3 py-2 outline-none focus:border-brand-600"
              />
              <select name="rating" defaultValue="5" className="rounded-xl border border-slate-300 px-3 py-2 outline-none focus:border-brand-600">
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{'★'.repeat(n)}</option>
                ))}
              </select>
            </div>
            <textarea
              name="text_ar"
              placeholder="رأيك في المنتج…"
              rows={3}
              className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2 outline-none focus:border-brand-600"
            />
            <button type="submit" className="mt-3 rounded-xl bg-brand-600 px-6 py-2.5 font-bold text-white hover:bg-brand-700">
              إرسال التقييم
            </button>
            <p className="mt-2 text-xs text-slate-400">يظهر تقييمك بعد مراجعته من الإدارة.</p>
          </form>
        </section>

        {/* Related products */}
        {related.length > 0 ? (
          <section className="mt-12">
            <h2 className="text-xl font-extrabold text-slate-900">منتجات ذات صلة</h2>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} locale={locale} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
