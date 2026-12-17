export type LocalOrderFulfillment = 'ambil' | 'antar';
export type LocalOrderPayment = 'tunai' | 'transfer' | 'online';

export type LocalCustomerOrderItem = {
  productId: string;
  productName: string;
  shopName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};

export type LocalCustomerOrder = {
  code: string;
  createdAt: string;
  items: LocalCustomerOrderItem[];
  subtotal: number;
  fulfillment: LocalOrderFulfillment;
  payment: LocalOrderPayment;
  paymentChannel?: string;
  recipientName: string;
  phone: string;
  address: string;
  note: string;
};

const ORDERS_STORAGE_KEY = 'ratis.customer.orders';
const MAX_STORED_ORDERS = 50;

export function getLocalCustomerOrders(): LocalCustomerOrder[] {
  try {
    const raw = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (order): order is LocalCustomerOrder =>
        typeof order === 'object' &&
        order !== null &&
        typeof (order as LocalCustomerOrder).code === 'string' &&
        Array.isArray((order as LocalCustomerOrder).items),
    );
  } catch {
    return [];
  }
}

export function saveLocalCustomerOrder(order: LocalCustomerOrder): LocalCustomerOrder[] {
  const next = [order, ...getLocalCustomerOrders()].slice(0, MAX_STORED_ORDERS);
  try {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Penyimpanan penuh/tidak tersedia: pesanan sesi ini tetap tampil sebagai sukses.
  }
  return next;
}
