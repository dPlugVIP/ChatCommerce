import CatalogPage from "@/components/pages/marketing/catalog";
import { getCatalogCategories, getCatalogProducts } from "@/lib/api/server-data";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const [products, categories] = await Promise.all([
    getCatalogProducts(),
    getCatalogCategories(),
  ]);
  return <CatalogPage key={q} products={products} categories={categories} initialQuery={q} />;
}
