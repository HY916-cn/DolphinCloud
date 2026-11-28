import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Desk, FormLoading, SkeletonGroup, Icon, link, MoveList, Notice, TxnListLoading, type IconName, type Move } from '@/components';
import { AppError, explain } from '@/lib/errors';
import { formatAmount } from '@/lib/format';
import { call } from '@/lib/rpc';
import { useMe } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Product = {
  id: string; name: string; price: number; cost: number | null; category: string | null;
  image_path: string | null; listed: boolean; stock: number; safety_stock: number;
};
type Problem = { title: string; text: string } | null;

const imageUrl = (path: string) => supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
// Best effort: a picture that stays behind only takes space. shortcut: one uploaded and never saved (the page closed
// first) stays in the bucket; clean the bucket by hand if that ever adds up.
const dropImage = (path: string | null) => { if (path) supabase.storage.from('product-images').remove([path]); };
const failure = (e: unknown) => (e instanceof AppError ? explain(e.code, e.detail) : explain(''));
const digits = (v: string, n = 6) => v.replace(/\D/g, '').slice(0, n);
// The picture types the product-images bucket accepts.
const IMAGE_TYPES = 'image/jpeg,image/png,image/webp';

// Scales a picture to at most 800px on its longest side as a JPEG at quality 0.8 (PHASE-1.md §6.7), on a white ground
// so transparent PNGs do not turn black.
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', 0.8));
}

function Field({ icon, label, error, hint, children }: { icon: IconName; label: string; error?: string | null; hint?: string; children: ReactNode }) {
  return (
    <label className={`dc-field ${error ? 'is-error' : ''}`}>
      <span className="dc-field-label"><Icon name={icon} />{label}</span>
      <span className="dc-input-wrap">{children}</span>
      {(error || hint) && <span className="dc-field-hint">{error ? <><Icon name="warning" />{error}</> : hint}</span>}
    </label>
  );
}

// 新增商品 (id "new") or 编辑商品 with its stock and the latest stock movements; the accountant reads 商品详情.
export default function ProductPage() {
  const { id, saved } = useLocalSearchParams<{ id: string; saved?: string }>();
  const editor = useMe().data!.roles.some((r) => r === 'storekeeper' || r === 'teacher' || r === 'president');
  const isNew = id === 'new' && editor;
  const product = useQuery({
    queryKey: ['products', id],
    enabled: !isNew,
    // The cost is kept from students: only product_costs (storekeeper, accountant, teacher) has it.
    queryFn: async () => {
      const [product, cost] = await Promise.all([
        supabase.from('products').select('id,name,price,category,image_path,listed,stock,safety_stock').eq('id', id).maybeSingle(),
        supabase.from('product_costs').select('cost').eq('id', id).maybeSingle(),
      ]);
      if (product.error) throw product.error;
      if (cost.error) throw cost.error;
      return product.data && ({ ...product.data, cost: cost.data?.cost ?? null } as Product);
    },
  });
  const back = () => router.navigate('/admin/products' as Href);
  return (
    <Desk title={isNew ? '新增商品' : editor ? '编辑商品' : '商品详情'} back={back}>
      {isNew ? <ProductForm product={null} /> : product.error ? <Notice tone="danger" title="暂时无法读取商品">请检查网络后刷新页面。</Notice>
        : product.isPending ? <SkeletonGroup className="dc-split"><FormLoading fields={5} /><FormLoading fields={2} /></SkeletonGroup>
        : !product.data ? <Notice tone="danger" title="未找到这件商品">请返回商品列表重新选择。</Notice>
        : (
          <div className="dc-split">
            {editor ? <ProductForm key={product.data.id} product={product.data} savedBefore={!!saved} /> : <ProductInfo product={product.data} />}
            <StockHistory product={product.data} editor={editor} />
          </div>
        )}
    </Desk>
  );
}

function ProductForm({ product, savedBefore = false }: { product: Product | null; savedBefore?: boolean }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(product?.name ?? '');
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [cost, setCost] = useState(product?.cost == null ? '' : String(product.cost));
  const [category, setCategory] = useState(product?.category ?? '');
  const [safety, setSafety] = useState(String(product?.safety_stock ?? 5));
  const [listed, setListed] = useState(product?.listed ?? false);
  const [imagePath, setImagePath] = useState(product?.image_path ?? null);
  const savedImage = useRef(product?.image_path ?? null); // the picture the saved product has
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(savedBefore);
  const [error, setError] = useState<Problem>(null);

  // The same rules as upsert_product: a name, a whole price of 1 to 1,000,000, a cost of 0 or more (the inputs take digits only).
  const nameProblem = tried && !name.trim() ? '请输入商品名称' : null;
  const priceOk = Number(price) >= 1 && Number(price) <= 1_000_000;
  const priceProblem = tried && !priceOk ? '价格要是 1～1,000,000 HTB 的整数' : null;

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!IMAGE_TYPES.split(',').includes(file.type)) return setError({ title: '不支持这种图片格式', text: '请选择 JPG、PNG 或 WebP 图片。' });
    setUploading(true);
    try {
      let blob: Blob;
      try {
        blob = await shrink(file);
      } catch {
        return setError({ title: '无法读取这张图片', text: '请换一张 JPG、PNG 或 WebP 图片。' });
      }
      const path = `${crypto.randomUUID()}.jpg`;
      const { error: e } = await supabase.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      // The bucket refuses other types and pictures over 5 MB (HTTP 415 / 413).
      const status = e?.statusCode;
      if (status === '415') return setError({ title: '服务器不接受这种图片格式', text: '请选择 JPG、PNG 或 WebP 图片。' });
      if (status === '413') return setError({ title: '图片太大', text: '请换一张小一些的图片。' });
      if (e) return setError({ title: '图片未能上传', text: '请检查网络后重新选择图片。' });
      if (imagePath !== savedImage.current) dropImage(imagePath);
      setImagePath(path);
    } finally {
      setUploading(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (busy || uploading || !name.trim() || !priceOk) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const row = await call<Product>('upsert_product', {
        p_id: product?.id ?? null, p_name: name.trim(), p_price: Number(price), p_cost: cost ? Number(cost) : null,
        p_category: category.trim() || null, p_image_path: imagePath, p_listed: listed,
        p_safety_stock: safety ? Number(safety) : null,
      });
      if (savedImage.current !== imagePath) dropImage(savedImage.current);
      savedImage.current = imagePath;
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      if (!product) return router.replace(`/admin/products/${row.id}?saved=1` as Href);
      setSaved(true);
    } catch (err) {
      setError(failure(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="dc-card dc-stack" onSubmit={save} noValidate aria-label="商品信息">
      <h2 className="heading">商品信息</h2>
      <Field icon="exchange" label="商品名称" error={nameProblem}>
        <input autoComplete="off" className="dc-input" value={name} maxLength={40} placeholder="例如 海豚书签" onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field icon="coin" label="价格" error={priceProblem} hint="1～1,000,000 HTB">
        <input autoComplete="off" className="dc-input" inputMode="numeric" value={price} placeholder="请输入价格" onChange={(e) => setPrice(digits(e.target.value, 7))} />
        <span className="dc-input-unit">HTB</span>
      </Field>
      <Field icon="savings" label="成本" hint="选填">
        <input autoComplete="off" className="dc-input" inputMode="numeric" value={cost} placeholder="选填" onChange={(e) => setCost(digits(e.target.value))} />
        <span className="dc-input-unit">HTB</span>
      </Field>
      <Field icon="passbook" label="分类" hint="选填，柜台按分类排列商品">
        <input autoComplete="off" className="dc-input" value={category} maxLength={20} placeholder="例如 文具" onChange={(e) => setCategory(e.target.value)} />
      </Field>
      <Field icon="inbox" label="安全库存" hint="库存不多于这个数时，总览提示入库">
        <input autoComplete="off" className="dc-input" inputMode="numeric" value={safety} placeholder="5" onChange={(e) => setSafety(digits(e.target.value))} />
        <span className="dc-input-unit">件</span>
      </Field>
      <div className="dc-field">
        <span className="dc-field-label"><Icon name="star" />商品图片</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
          <span className="dc-tile-icon dc-kind-exchange" style={{ width: 96, height: 96, overflow: 'hidden', flex: 'none' }}>
            {imagePath ? <img src={imageUrl(imagePath)} alt="商品图片预览" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <Icon name="exchange" />}
          </span>
          <button type="button" className={`dc-btn dc-btn-secondary dc-btn-sm ${uploading ? 'is-loading' : ''}`}
            onClick={() => fileInput.current?.click()}>
            {uploading ? '正在上传' : imagePath ? '更换图片' : '选择图片'}
          </button>
          {imagePath && !uploading && (
            <button type="button" className="dc-btn dc-btn-ghost dc-btn-sm"
              onClick={() => { if (imagePath !== savedImage.current) dropImage(imagePath); setImagePath(null); }}>
              移除图片
            </button>
          )}
          <input ref={fileInput} type="file" accept={IMAGE_TYPES} hidden aria-label="选择商品图片"
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        <span className="dc-field-hint">JPG、PNG 或 WebP</span>
      </div>
      <label className="dc-switch">
        <span className="dc-switch-text"><b>上架</b><small>上架后柜台可以兑换这件商品</small></span>
        <input type="checkbox" role="switch" checked={listed} onChange={(e) => setListed(e.target.checked)} />
        <span className="dc-switch-track" />
      </label>
      {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
      {saved && !error && <Notice tone="success" title="商品已保存">{listed ? '商品已上架，柜台可以兑换。' : '商品已下架，柜台不再显示。'}</Notice>}
      <div>
        <button className={`dc-btn dc-btn-primary dc-btn-sm ${busy ? 'is-loading' : ''}`} type="submit" disabled={uploading}>
          {busy ? '正在保存' : '保存商品'}
        </button>
      </div>
    </form>
  );
}

function ProductInfo({ product: p }: { product: Product }) {
  return (
    <section className="dc-card dc-stack" aria-label="商品信息">
      <h2 className="heading">商品信息</h2>
      {p.image_path && (
        <span className="dc-tile-icon dc-kind-exchange" style={{ width: 96, height: 96, overflow: 'hidden' }}>
          <img src={imageUrl(p.image_path)} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </span>
      )}
      <dl className="dc-kv">
        <div><dt>商品名称</dt><dd>{p.name}</dd></div>
        <div><dt>价格</dt><dd>{formatAmount(p.price)}<small>HTB</small></dd></div>
        <div><dt>成本</dt><dd>{p.cost == null ? '未填写' : <>{formatAmount(p.cost)}<small>HTB</small></>}</dd></div>
        <div><dt>分类</dt><dd>{p.category ?? '未分类'}</dd></div>
        <div><dt>安全库存</dt><dd>{formatAmount(p.safety_stock)}<small>件</small></dd></div>
        <div><dt>状态</dt><dd>{p.listed ? '已上架' : '已下架'}</dd></div>
      </dl>
    </section>
  );
}

// The stock and its latest movements; stock in and out is done on 出入库, which opens with this product picked.
function StockHistory({ product, editor }: { product: Product; editor: boolean }) {
  const moves = useQuery({
    queryKey: ['stock_movements', product.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_movements').select('id,kind,qty_delta,note,created_at')
        .eq('product_id', product.id).order('created_at', { ascending: false }).limit(10);
      if (error) throw error;
      return data as Move[];
    },
  });
  return (
    <section className="dc-stack" aria-label="库存">
      <div className="dc-card dc-stack">
        <h2 className="heading">库存</h2>
        <dl className="dc-kv">
          <div className="is-total"><dt>当前库存</dt><dd>{formatAmount(product.stock)}<small>件</small></dd></div>
        </dl>
        {editor && <div><a className="dc-btn dc-btn-secondary dc-btn-sm" {...link(`/admin/stock?product=${product.id}`)}><Icon name="inbox" />去出入库</a></div>}
      </div>
      <h2 className="heading">库存变动</h2>
      {moves.error ? <Notice tone="danger" title="暂时无法读取库存变动">请检查网络后刷新页面。</Notice>
        : !moves.data ? <TxnListLoading label="正在加载库存变动" />
        : !moves.data.length ? <p className="dc-top-sub">还没有库存变动。</p>
        : <MoveList moves={moves.data} label="最近 10 条库存变动" />}
    </section>
  );
}
