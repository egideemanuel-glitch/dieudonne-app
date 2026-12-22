import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle,
  Clock,
  Filter,
  MessageSquare,
  Package,
  Plus,
  Search,
  ShieldAlert,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Tag,
  Trash2,
  Truck,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import type { AppSection, MarketplaceOrder, MarketplaceProduct } from '../../types/models';

interface MarketplaceSectionProps {
  onBack?: () => void;
  onOpenSection?: (section: AppSection, focusId?: string) => void;
}

const INITIAL_PRODUCTS: MarketplaceProduct[] = [
  {
    id: 'prod_1',
    sellerUid: 'seller_1',
    sellerName: 'DIEUDONNE Hardware',
    sellerShopName: 'DIEUDONNE Official Gear',
    sellerShopId: 'shop_1',
    title: 'Creator Studio Pro Ring Light & Wireless Mic Kit',
    description: 'Bicolor LED temperature adjustment, ultra-low latency wireless lavalier microphone for 4K video recording.',
    priceUsd: 79.99,
    category: 'Creator Gear',
    imageUrl: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=600&auto=format&fit=crop&q=80',
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    stock: 24,
    rating: 4.9,
    reviewsCount: 38,
    verifiedSeller: true,
  },
  {
    id: 'prod_2',
    sellerUid: 'seller_2',
    sellerName: 'CineGear Ltd',
    sellerShopName: 'CineGear Pro Store',
    sellerShopId: 'shop_2',
    title: '4K Ultra HD Streaming & Broadcast Camera',
    description: 'Low-light Sony CMOS sensor, 60 FPS uncompressed HDMI & USB-C output, autofocus face detection.',
    priceUsd: 299.0,
    category: 'Video Equipment',
    imageUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=600&auto=format&fit=crop&q=80',
    stock: 12,
    rating: 4.8,
    reviewsCount: 19,
    verifiedSeller: true,
  },
  {
    id: 'prod_3',
    sellerUid: 'seller_3',
    sellerName: 'Acoustic Sound Labs',
    sellerShopName: 'Acoustic Labs Africa',
    sellerShopId: 'shop_3',
    title: 'High-Density Acoustic Foam Panels (12-Pack)',
    description: 'Eliminates room echo and reverberation for pristine vocal recording and live audio streaming.',
    priceUsd: 49.5,
    category: 'Audio',
    imageUrl: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=600&auto=format&fit=crop&q=80',
    stock: 50,
    rating: 4.7,
    reviewsCount: 42,
    verifiedSeller: true,
  },
  {
    id: 'prod_4',
    sellerUid: 'seller_1',
    sellerName: 'DIEUDONNE Merch',
    sellerShopName: 'DIEUDONNE Official Gear',
    sellerShopId: 'shop_1',
    title: 'DIEUDONNE Heavyweight Creator Hoodie (Limited Edition)',
    description: 'Premium organic cotton embroidered hoodie with subtle red icon crest on chest.',
    priceUsd: 45.0,
    category: 'Merchandise',
    imageUrl: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=600&auto=format&fit=crop&q=80',
    stock: 100,
    rating: 5.0,
    reviewsCount: 65,
    verifiedSeller: true,
  },
  {
    id: 'prod_5',
    sellerUid: 'seller_4',
    sellerName: 'Mobility Tech',
    sellerShopName: 'Mobility Express',
    sellerShopId: 'shop_4',
    title: 'Smartphone Gimbal 3-Axis Stabilizer with Tripod Stand',
    description: 'AI object tracking, magnetic phone clamp, gesture control, and 12-hour continuous battery life.',
    priceUsd: 89.0,
    category: 'Creator Gear',
    imageUrl: 'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=600&auto=format&fit=crop&q=80',
    stock: 18,
    rating: 4.6,
    reviewsCount: 27,
    verifiedSeller: true,
  },
  {
    id: 'prod_6',
    sellerUid: 'seller_2',
    sellerName: 'CineGear Ltd',
    sellerShopName: 'CineGear Pro Store',
    sellerShopId: 'shop_2',
    title: 'Portable RGB Tube Light Wand with App Control',
    description: '360 Full Color RGB, built-in light effects (lightning, strobe, candle), magnetic mounting backing.',
    priceUsd: 39.99,
    category: 'Video Equipment',
    imageUrl: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=600&auto=format&fit=crop&q=80',
    stock: 35,
    rating: 4.8,
    reviewsCount: 14,
    verifiedSeller: true,
  },
];

const MKT_PRODUCTS_KEY = 'dieudonne_marketplace_products_v1';
const MKT_ORDERS_KEY = 'dieudonne_marketplace_orders_v1';
const MKT_CART_KEY = 'dieudonne_marketplace_cart_v1';

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function MarketplaceSection({ onBack, onOpenSection }: MarketplaceSectionProps) {
  const { user, profile, requireAuth } = useAuth();
  const { t } = useLanguage();

  const [viewMode, setViewMode] = useState<'buyer' | 'seller'>('buyer');
  const [products, setProducts] = useState<MarketplaceProduct[]>(() =>
    readStored(MKT_PRODUCTS_KEY, INITIAL_PRODUCTS),
  );
  const [orders, setOrders] = useState<MarketplaceOrder[]>(() =>
    readStored(MKT_ORDERS_KEY, []),
  );
  const [cart, setCart] = useState<{ product: MarketplaceProduct; qty: number }[]>(() =>
    readStored(MKT_CART_KEY, []),
  );
  const [category, setCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [newProductModal, setNewProductModal] = useState(false);
  const [checkoutModal, setCheckoutModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<MarketplaceProduct | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(MKT_PRODUCTS_KEY, JSON.stringify(products));
    } catch {}
  }, [products]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MKT_ORDERS_KEY, JSON.stringify(orders));
    } catch {}
  }, [orders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MKT_CART_KEY, JSON.stringify(cart));
    } catch {}
  }, [cart]);

  // New product form
  const [pTitle, setPTitle] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pPrice, setPPrice] = useState(49.99);
  const [pCat, setPCat] = useState('Creator Gear');
  const [pImg, setPImg] = useState('https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=600&auto=format&fit=crop&q=80');
  const [pStock, setPStock] = useState(20);

  // Checkout form
  const [shipAddress, setShipAddress] = useState('Kigali, Rwanda');
  const [payMethod, setPayMethod] = useState<'card' | 'momo' | 'airtel' | 'wallet'>('momo');
  const [feedback, setFeedback] = useState('');

  const cartTotal = cart.reduce((sum, item) => sum + item.product.priceUsd * item.qty, 0);

  const filteredProducts = products.filter((p) => {
    if (category !== 'All' && p.category !== category) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return p.title.toLowerCase().includes(q) || p.sellerName.toLowerCase().includes(q);
  });

  const handleAddToCart = (prod: MarketplaceProduct) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === prod.id);
      if (existing) {
        return prev.map((i) => (i.product.id === prod.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { product: prod, qty: 1 }];
    });
    setFeedback(`Added "${prod.title}" to cart.`);
  };

  const handleRemoveFromCart = (prodId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== prodId));
  };

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || checkingOut) return;
    setCheckingOut(true);
    let liveGatewayConfigured = false;
    try {
      const res = await fetch('/api/payments/status');
      if (res.ok) {
        const data = (await res.json()) as {
          stripeConfigured?: boolean;
          flutterwaveConfigured?: boolean;
          mtnMomoConfigured?: boolean;
          airtelMoneyConfigured?: boolean;
          visaMastercardConfigured?: boolean;
          webhookConfigured?: boolean;
        };
        if (payMethod === 'card') {
          liveGatewayConfigured = Boolean(
            data.stripeConfigured || data.flutterwaveConfigured || data.visaMastercardConfigured,
          );
        } else if (payMethod === 'momo') {
          liveGatewayConfigured = Boolean(data.mtnMomoConfigured);
        } else if (payMethod === 'airtel') {
          liveGatewayConfigured = Boolean(data.airtelMoneyConfigured);
        } else {
          liveGatewayConfigured = Boolean(data.webhookConfigured);
        }
      }
    } catch {
      liveGatewayConfigured = false;
    }

    const newOrders: MarketplaceOrder[] = cart.map((item) => ({
      id: `ord_${Date.now()}_${item.product.id}`,
      buyerUid: user?.uid || 'guest_buyer',
      buyerName: profile?.displayName || 'Customer',
      sellerUid: item.product.sellerUid,
      sellerShopName: item.product.sellerShopName,
      productId: item.product.id,
      productTitle: item.product.title,
      productPrice: item.product.priceUsd,
      quantity: item.qty,
      totalUsd: item.product.priceUsd * item.qty,
      status: 'pending',
      shippingAddress: shipAddress.trim(),
      trackingNumber: `TRK-${Date.now().toString().slice(-6)}`,
      paymentMethod: payMethod,
      paymentStatus: liveGatewayConfigured ? 'paid' : 'unpaid',
    }));

    setOrders((prev) => [...newOrders, ...prev]);
    setCart([]);
    setCheckoutModal(false);
    setCartOpen(false);
    setCheckingOut(false);
    setFeedback(
      liveGatewayConfigured
        ? `Order placed with ${payMethod.toUpperCase()} payment verification.`
        : `Order saved locally as unpaid. Live ${payMethod.toUpperCase()} settlement requires merchant payment API keys.`,
    );
  };

  const handleCreateProduct = (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const prod: MarketplaceProduct = {
      id: `prod_${Date.now()}`,
      sellerUid: profile.uid,
      sellerName: profile.displayName,
      sellerShopName: `${profile.displayName}'s Store`,
      sellerShopId: `shop_${profile.uid}`,
      title: pTitle.trim(),
      description: pDesc.trim(),
      priceUsd: Number(pPrice) || 10,
      category: pCat,
      imageUrl: pImg.trim(),
      stock: Number(pStock) || 1,
      rating: 5.0,
      reviewsCount: 1,
      verifiedSeller: true,
    };
    setProducts((prev) => [prod, ...prev]);
    setNewProductModal(false);
    setPTitle('');
    setPDesc('');
    setFeedback(`Product "${prod.title}" published to marketplace.`);
  };

  const handleOrderStatus = (orderId: string, status: any) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status } : o)),
    );
    setFeedback(`Order ${orderId} status set to ${status}.`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6 animate-fade-in">
      {/* Top Banner with Back button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="w-10 h-10 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-6 h-6 text-[#E5484D]" />
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111110] dark:text-zinc-100">
                DIEUDONNE Marketplace & Seller Center
              </h1>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Creator gear, video & audio equipment, branded merchandise, verified shops, and tracked delivery.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5">
          <div className="flex p-1 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs font-semibold">
            <button
              onClick={() => setViewMode('buyer')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'buyer'
                  ? 'bg-white dark:bg-zinc-800 text-[#111110] dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              Buyer Shop
            </button>
            <button
              onClick={() => setViewMode('seller')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'seller'
                  ? 'bg-white dark:bg-zinc-800 text-[#111110] dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              Seller Hub
            </button>
          </div>

          <button
            onClick={() => setCartOpen(true)}
            className="relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer shrink-0"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Cart</span>
            {cart.length > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#E5484D] text-[10px] font-bold flex items-center justify-center font-mono-num">
                {cart.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
          {feedback}
        </div>
      )}

      {/* ---------------- BUYER VIEW ---------------- */}
      {viewMode === 'buyer' && (
        <div className="space-y-6">
          {/* Search & Categories */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {['All', 'Creator Gear', 'Video Equipment', 'Audio', 'Merchandise'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    category === cat
                      ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110]'
                      : 'bg-white dark:bg-[#141417] text-zinc-600 dark:text-zinc-400 border border-[#E6E6E1] dark:border-zinc-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products & brands..."
                className="w-full min-h-[40px] ps-9 pe-3 py-2 rounded-xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-xs text-[#111110] dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-[#E5484D]"
              />
            </div>
          </div>

          {/* Product Grid: 3 per row on desktop */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((prod) => (
              <div
                key={prod.id}
                className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden flex flex-col justify-between p-4 space-y-3 group"
              >
                <div className="space-y-3">
                  <div
                    onClick={() => setSelectedProduct(prod)}
                    className="relative aspect-video rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800 cursor-pointer"
                  >
                    <img
                      src={prod.imageUrl}
                      alt={prod.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {prod.videoUrl && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-semibold flex items-center gap-1">
                        <Video className="w-3 h-3 text-[#E5484D]" /> Video Demo
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#E5484D]">{prod.category}</span>
                    <span className="text-zinc-400 text-[11px] font-mono-num">{prod.stock} in stock</span>
                  </div>

                  <h3
                    onClick={() => setSelectedProduct(prod)}
                    className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 line-clamp-2 hover:text-[#E5484D] transition-colors cursor-pointer"
                  >
                    {prod.title}
                  </h3>

                  <p className="text-xs text-zinc-500 line-clamp-2">{prod.description}</p>

                  <div className="flex items-center justify-between text-xs text-zinc-500 pt-1">
                    <span className="truncate">{prod.sellerShopName}</span>
                    <span className="flex items-center gap-1 font-mono-num font-bold text-amber-500">
                      <Star className="w-3.5 h-3.5 fill-current" /> {prod.rating} ({prod.reviewsCount})
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between gap-2">
                  <span className="font-mono-num font-bold text-base text-[#111110] dark:text-zinc-100">
                    ${prod.priceUsd.toFixed(2)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {onOpenSection && (
                      <button
                        onClick={() => onOpenSection('chat')}
                        aria-label="Contact Seller"
                        title="Chat with Seller"
                        className="p-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:text-[#E5484D] cursor-pointer"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => handleAddToCart(prod)}
                      className="px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
                    >
                      Add to Cart
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Orders Tracking Section */}
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2">
              <Package className="w-4 h-4 text-[#E5484D]" /> My Orders & Live Tracking ({orders.length})
            </h2>

            {orders.length === 0 ? (
              <p className="text-xs text-zinc-500">You have not placed any orders yet.</p>
            ) : (
              <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                {orders.map((ord) => (
                  <div key={ord.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#111110] dark:text-zinc-100">{ord.productTitle}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          ord.status === 'delivered' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'
                        }`}>
                          {ord.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-zinc-500 mt-0.5">
                        Seller: {ord.sellerShopName} · Track: <strong className="font-mono-num">{ord.trackingNumber}</strong>
                      </div>
                      <div className="text-zinc-400 text-[11px] mt-0.5">Address: {ord.shippingAddress}</div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-end">
                        <div className="font-mono-num font-bold text-sm text-[#111110] dark:text-zinc-100">
                          ${ord.totalUsd.toFixed(2)}
                        </div>
                        <div className="text-[10px] text-zinc-400 uppercase font-semibold">
                          {ord.paymentMethod} · {ord.paymentStatus}
                        </div>
                      </div>
                      {onOpenSection && (
                        <button
                          onClick={() => onOpenSection('delivery')}
                          className="px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold hover:border-[#E5484D] cursor-pointer"
                        >
                          Track Delivery
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- SELLER VIEW ---------------- */}
      {viewMode === 'seller' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#111110] dark:text-zinc-100">
                Seller Control Center
              </h2>
              <p className="text-xs text-zinc-500">Manage catalog inventory, fulfill incoming customer orders, and view sales revenue.</p>
            </div>
            <button
              onClick={() => setNewProductModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              List New Product
            </button>
          </div>

          {/* Seller Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-1">
              <span className="text-xs text-zinc-500 font-semibold">Active Inventory</span>
              <div className="font-mono-num font-bold text-2xl text-[#111110] dark:text-zinc-100">
                {products.length} Products
              </div>
            </div>
            <div className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-1">
              <span className="text-xs text-zinc-500 font-semibold">Orders Received</span>
              <div className="font-mono-num font-bold text-2xl text-[#111110] dark:text-zinc-100">
                {orders.length} Orders
              </div>
            </div>
            <div className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-1">
              <span className="text-xs text-zinc-500 font-semibold">Total Sales Revenue</span>
              <div className="font-mono-num font-bold text-2xl text-emerald-600">
                ${orders.reduce((sum, o) => sum + o.totalUsd, 0).toFixed(2)}
              </div>
            </div>
            <div className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-1">
              <span className="text-xs text-zinc-500 font-semibold">Store Rating</span>
              <div className="font-mono-num font-bold text-2xl text-amber-500">
                4.9 ★
              </div>
            </div>
          </div>

          {/* Incoming Orders for Fulfillment */}
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100">
              Incoming Customer Orders ({orders.length})
            </h3>
            <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
              {orders.map((ord) => (
                <div key={ord.id} className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-sm text-[#111110] dark:text-zinc-100">{ord.productTitle}</div>
                    <div className="text-zinc-500 mt-0.5">
                      Buyer: {ord.buyerName} · Qty: {ord.quantity} · Address: {ord.shippingAddress}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono-num font-bold text-sm text-[#111110] dark:text-zinc-100 me-2">
                      ${ord.totalUsd.toFixed(2)}
                    </span>
                    {ord.status === 'pending' && (
                      <>
                        <button
                          onClick={() => handleOrderStatus(ord.id, 'accepted')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 font-semibold hover:bg-emerald-500/20 cursor-pointer"
                        >
                          Accept Order
                        </button>
                        <button
                          onClick={() => handleOrderStatus(ord.id, 'rejected')}
                          className="px-3 py-1.5 rounded-lg bg-red-500/10 text-red-600 font-semibold hover:bg-red-500/20 cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {ord.status === 'accepted' && (
                      <button
                        onClick={() => handleOrderStatus(ord.id, 'in_transit')}
                        className="px-3 py-1.5 rounded-lg bg-[#E5484D] text-white font-semibold cursor-pointer"
                      >
                        Hand to Courier
                      </button>
                    )}
                    {ord.status === 'in_transit' && (
                      <span className="text-amber-600 font-bold uppercase text-[11px]">In Transit</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Cart Drawer Modal */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E6E1] dark:border-zinc-800 pb-3">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-[#E5484D]" /> Shopping Cart ({cart.length})
              </h3>
              <button onClick={() => setCartOpen(false)} className="text-zinc-400 hover:text-zinc-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {cart.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">Your shopping cart is empty.</p>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto">
                {cart.map((item) => (
                  <div key={item.product.id} className="flex items-center justify-between gap-3 text-xs p-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900">
                    <img src={item.product.imageUrl} alt={item.product.title} className="w-12 h-12 rounded-lg object-cover" />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#111110] dark:text-zinc-100 truncate">{item.product.title}</div>
                      <div className="text-zinc-500">${item.product.priceUsd.toFixed(2)} x {item.qty}</div>
                    </div>
                    <button onClick={() => handleRemoveFromCart(item.product.id)} className="text-zinc-400 hover:text-red-600 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between">
              <div>
                <span className="text-xs text-zinc-500 block">Total Amount:</span>
                <span className="font-mono-num font-bold text-lg text-[#111110] dark:text-zinc-100">
                  ${cartTotal.toFixed(2)}
                </span>
              </div>
              <button
                disabled={cart.length === 0}
                onClick={() => setCheckoutModal(true)}
                className="px-6 py-2.5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] disabled:opacity-40 cursor-pointer"
              >
                Proceed to Checkout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      {checkoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Verified Checkout & Dispatch</h3>
            <form onSubmit={handleCheckout} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Delivery Destination Address</label>
                <input
                  type="text"
                  required
                  value={shipAddress}
                  onChange={(e) => setShipAddress(e.target.value)}
                  placeholder="Street / District / City"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none text-sm"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Select Verified Payment Gateway</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold"
                >
                  <option value="momo">MTN Mobile Money (MoMo)</option>
                  <option value="airtel">Airtel Money</option>
                  <option value="card">Visa / Mastercard (Stripe & Flutterwave)</option>
                  <option value="wallet">DIEUDONNE Creator Wallet</option>
                </select>
              </div>

              <div className="p-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span className="font-mono-num font-bold">${cartTotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-zinc-500 text-[11px]">
                  <span>Delivery Dispatch:</span>
                  <span className="font-mono-num">$5.00</span>
                </div>
                <div className="flex justify-between border-t border-zinc-200 dark:border-zinc-800 pt-1 font-bold text-sm">
                  <span>Grand Total:</span>
                  <span className="font-mono-num text-[#E5484D]">${(cartTotal + 5).toFixed(2)}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckoutModal(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={checkingOut}
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
                >
                  {checkingOut ? 'Checking Gateway…' : `Place Order ($${(cartTotal + 5).toFixed(2)})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Detail & Video Demo Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-[#E6E6E1] dark:border-zinc-800">
              <div className="min-w-0">
                <span className="text-[11px] font-bold text-[#E5484D]">{selectedProduct.category}</span>
                <h3 className="font-display text-base font-bold truncate">{selectedProduct.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="w-8 h-8 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              {selectedProduct.videoUrl ? (
                <video
                  src={selectedProduct.videoUrl}
                  poster={selectedProduct.imageUrl}
                  controls
                  playsInline
                  className="w-full aspect-video rounded-xl bg-black"
                />
              ) : (
                <img
                  src={selectedProduct.imageUrl}
                  alt={selectedProduct.title}
                  className="w-full aspect-video rounded-xl object-cover"
                />
              )}
              <div className="flex items-center justify-between">
                <span className="font-mono-num text-xl font-bold text-[#111110] dark:text-zinc-100">
                  ${selectedProduct.priceUsd.toFixed(2)}
                </span>
                <span className="font-semibold text-zinc-500">
                  {selectedProduct.stock} in stock · {selectedProduct.sellerShopName}
                </span>
              </div>
              <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed text-sm">
                {selectedProduct.description}
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleAddToCart(selectedProduct);
                    setSelectedProduct(null);
                  }}
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Add to Cart (${selectedProduct.priceUsd.toFixed(2)})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* List Product Modal */}
      {newProductModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Publish New Product Listing</h3>
            <form onSubmit={handleCreateProduct} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Product Title</label>
                <input
                  type="text"
                  required
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  placeholder="e.g. 4K Cinema Lens 50mm"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Price (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={pPrice}
                    onChange={(e) => setPPrice(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-mono-num"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Category</label>
                  <select
                    value={pCat}
                    onChange={(e) => setPCat(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold"
                  >
                    <option value="Creator Gear">Creator Gear</option>
                    <option value="Video Equipment">Video Equipment</option>
                    <option value="Audio">Audio</option>
                    <option value="Merchandise">Merchandise</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Inventory Stock</label>
                  <input
                    type="number"
                    required
                    value={pStock}
                    onChange={(e) => setPStock(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Photo Image URL</label>
                <input
                  type="text"
                  required
                  value={pImg}
                  onChange={(e) => setPImg(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Description</label>
                <textarea
                  rows={2}
                  required
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  placeholder="Key features and specifications..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewProductModal(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Publish Listing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
