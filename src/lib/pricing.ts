export type ProductPricingInput = {
  id?: string
  name?: string
  price: number
  originalPrice?: number | null
  discountPercent?: number | null
}

export type ProductPricing = {
  originalPrice: number
  discountedPrice: number
  saved: number
  discountPercent: number
  hasDiscount: boolean
}

export function seededDiscount(seed: string, min = 10, max = 25): number {
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  return min + (hash % (max - min + 1))
}

export function computeProductPricing(product: ProductPricingInput): ProductPricing {
  const price = product.price

  if (typeof product.originalPrice === 'number' && product.originalPrice > price) {
    const originalPrice = product.originalPrice
    const saved = originalPrice - price
    return {
      originalPrice,
      discountedPrice: price,
      saved,
      discountPercent: Math.round((saved / originalPrice) * 100),
      hasDiscount: true,
    }
  }

  if (typeof product.discountPercent === 'number' && product.discountPercent > 0) {
    const originalPrice = Math.round(price / (1 - product.discountPercent / 100))
    const saved = originalPrice - price
    return {
      originalPrice,
      discountedPrice: price,
      saved,
      discountPercent: product.discountPercent,
      hasDiscount: originalPrice > price,
    }
  }

  const discountPercent = seededDiscount(product.id || product.name || 'ratis')
  const originalPrice = price
  const discountedPrice = Math.round(originalPrice * (1 - discountPercent / 100))
  const saved = originalPrice - discountedPrice
  return { originalPrice, discountedPrice, saved, discountPercent, hasDiscount: saved > 0 }
}
