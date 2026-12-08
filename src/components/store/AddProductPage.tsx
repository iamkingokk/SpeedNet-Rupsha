import React, { useState } from 'react';
import {
  Cable,
  Check,
  CheckCircle2,
  Edit3,
  Layers,
  PackagePlus,
  PlugZap,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { formatUnitPrice } from '../../utils/calculations';

type ProductGroup = 'fiber' | 'tj' | 'patch';

export const AddProductPage: React.FC = () => {
  const { catalog, updateMaterialCatalog, setUserSection, canPerform } =
    useIspStore();
  const canAddProduct = canPerform('addProduct', 'add');
  const canEditProduct = canPerform('addProduct', 'edit');
  const canDeleteProduct = canPerform('addProduct', 'delete');

  // Add Product form state
  const [group, setGroup] = useState<ProductGroup>('fiber');
  const [productName, setProductName] = useState('');
  const [productPrice, setProductPrice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Inline edit state
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPrice, setEditPrice] = useState('');

  const handleAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAddProduct) {
      setError('Your role does not have Add permission for Add Product.');
      return;
    }
    const cleanName = productName.trim();
    const numericPrice = Number(productPrice.trim());

    if (!cleanName) {
      setError('Please enter a product name.');
      return;
    }
    if (
      productPrice.trim() === '' ||
      !Number.isFinite(numericPrice) ||
      numericPrice < 0
    ) {
      setError('Please enter a valid unit price (৳ 0 or more).');
      return;
    }
    const roundedPrice = Math.round(numericPrice * 10000) / 10000;

    setError(null);
    const id = `${group}-${Date.now()}`;

    if (group === 'fiber') {
      updateMaterialCatalog({
        ...catalog,
        fiberOptions: [
          ...catalog.fiberOptions,
          { id, name: cleanName, ratePerMeter: roundedPrice },
        ],
      });
    } else if (group === 'tj') {
      updateMaterialCatalog({
        ...catalog,
        tjOptions: [
          ...catalog.tjOptions,
          { id, name: cleanName, unitPrice: roundedPrice },
        ],
      });
    } else {
      updateMaterialCatalog({
        ...catalog,
        patchCordOptions: [
          ...catalog.patchCordOptions,
          { id, name: cleanName, unitPrice: roundedPrice },
        ],
      });
    }

    setProductName('');
    setProductPrice('');
    setFeedback(
      `Added "${cleanName}" (${formatUnitPrice(roundedPrice)}${group === 'fiber' ? '/m' : '/pc'}) — now live in all Registration & Product Ledger dropdowns.`,
    );
  };

  const startEdit = (
    itemGroup: ProductGroup,
    id: string,
    name: string,
    price: number,
  ) => {
    if (!canEditProduct) {
      setError('Your role does not have Edit permission for Add Product.');
      return;
    }
    setEditingKey(`${itemGroup}:${id}`);
    setEditName(name);
    setEditPrice(String(price));
  };

  const saveEdit = (itemGroup: ProductGroup, id: string) => {
    if (!canEditProduct) return;
    const cleanName = editName.trim();
    const parsedEditPrice = Number(editPrice.trim());
    if (!cleanName) {
      setError('Please enter a product name.');
      return;
    }
    if (
      editPrice.trim() === '' ||
      !Number.isFinite(parsedEditPrice) ||
      parsedEditPrice < 0
    ) {
      setError('Please enter a valid unit price (৳ 0 or more).');
      return;
    }
    const numericPrice = Math.round(parsedEditPrice * 10000) / 10000;
    setError(null);

    if (itemGroup === 'fiber') {
      updateMaterialCatalog({
        ...catalog,
        fiberOptions: catalog.fiberOptions.map((item) =>
          item.id === id
            ? { ...item, name: cleanName, ratePerMeter: numericPrice }
            : item,
        ),
      });
    } else if (itemGroup === 'tj') {
      updateMaterialCatalog({
        ...catalog,
        tjOptions: catalog.tjOptions.map((item) =>
          item.id === id
            ? { ...item, name: cleanName, unitPrice: numericPrice }
            : item,
        ),
      });
    } else {
      updateMaterialCatalog({
        ...catalog,
        patchCordOptions: catalog.patchCordOptions.map((item) =>
          item.id === id
            ? { ...item, name: cleanName, unitPrice: numericPrice }
            : item,
        ),
      });
    }

    setEditingKey(null);
    setFeedback(
      `Updated "${cleanName}" price to ${formatUnitPrice(numericPrice)}${itemGroup === 'fiber' ? '/m' : '/pc'} across all dropdowns.`,
    );
  };

  const deleteItem = (itemGroup: ProductGroup, id: string, name: string) => {
    if (!canDeleteProduct) {
      setError('Your role does not have Delete permission for Add Product.');
      return;
    }
    if (id === 'none') return;
    if (itemGroup === 'fiber') {
      updateMaterialCatalog({
        ...catalog,
        fiberOptions: catalog.fiberOptions.filter((f) => f.id !== id),
      });
    } else if (itemGroup === 'tj') {
      updateMaterialCatalog({
        ...catalog,
        tjOptions: catalog.tjOptions.filter((t) => t.id !== id),
      });
    } else {
      updateMaterialCatalog({
        ...catalog,
        patchCordOptions: catalog.patchCordOptions.filter((p) => p.id !== id),
      });
    }
    setFeedback(`Removed "${name}" from store product catalog.`);
  };

  const totalProducts =
    catalog.fiberOptions.length +
    catalog.tjOptions.filter((t) => t.id !== 'none').length +
    catalog.patchCordOptions.filter((p) => p.id !== 'none').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            Store Management · Product Catalog &amp; Pricing
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Add Product &amp; Master Price List
          </h1>
          <p className="font-bengali text-xs text-slate-500 mt-1">
            এখানে প্রোডাক্টের নাম ও দাম যোগ বা আপডেট করলে Registration Form এবং
            Product Ledger-এর সব ড্রপডাউনে অটোমেটিক প্রাইস সহ শো করবে
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUserSection('product-ledger')}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
        >
          Open Product Ledger →
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          data-testid="add-product-feedback"
          className="rounded-xl glass-panel border-emerald-300/80 bg-emerald-50/75 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-800 hover:text-emerald-950 font-semibold cursor-pointer min-h-[36px] px-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 3 Category Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="glass-panel rounded-2xl p-4 sm:p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-blue-700">Fiber Cables</p>
            <p className="text-xl sm:text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
              {catalog.fiberOptions.length}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Priced per meter (৳/m)
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-700 flex items-center justify-center">
            <Cable className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="glass-panel rounded-2xl p-4 sm:p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-amber-700">
              TJ Boxes / Enclosures
            </p>
            <p className="text-xl sm:text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
              {catalog.tjOptions.filter((t) => t.id !== 'none').length}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Priced per piece (৳/pc)
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center">
            <Layers className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="glass-panel rounded-2xl p-4 sm:p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-700">
              Patch Cords &amp; Total Items
            </p>
            <p className="text-xl sm:text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
              {catalog.patchCordOptions.filter((p) => p.id !== 'none').length}{' '}
              <span className="text-xs font-sans font-normal text-slate-500">
                ({totalProducts} total)
              </span>
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Synced to all dropdown menus
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-emerald-600/10 text-emerald-700 flex items-center justify-center">
            <PlugZap className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* Add New Product Form */}
      <section className="glass-panel rounded-2xl p-4 sm:p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <span className="w-8 h-8 rounded-xl bg-blue-600/10 text-blue-700 flex items-center justify-center">
            <PackagePlus className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Add New Store Product
            </h2>
            <p className="text-xs text-slate-500">
              Every product you add here appears automatically with its price in
              all dropdowns.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700"
          >
            {error}
          </div>
        )}

        <form
          onSubmit={handleAddProduct}
          className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
        >
          <div className="md:col-span-3">
            <label
              htmlFor="add-prod-group"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Product Category *
            </label>
            <select
              id="add-prod-group"
              value={group}
              onChange={(e) => setGroup(e.target.value as ProductGroup)}
              className="w-full px-3 py-2.5 min-h-[44px] text-sm rounded-xl glass-input"
            >
              <option value="fiber">Fiber Cable (৳/meter)</option>
              <option value="tj">TJ Box / Enclosure (৳/piece)</option>
              <option value="patch">Patch Cord (৳/piece)</option>
            </select>
          </div>

          <div className="md:col-span-5">
            <label
              htmlFor="add-prod-name"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Product Name *
            </label>
            <input
              id="add-prod-name"
              type="text"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder={
                group === 'fiber'
                  ? 'e.g. 12-Core Backbone Optical Fiber'
                  : group === 'tj'
                    ? 'e.g. 16-Core Waterproof TJ Box'
                    : 'e.g. SC-APC Armored Patch Cord (5m)'
              }
              className="w-full px-3.5 py-2.5 min-h-[44px] text-sm rounded-xl glass-input"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="add-prod-price"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Price ({group === 'fiber' ? '৳/m' : '৳/pc'}) *
            </label>
            <input
              id="add-prod-price"
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={productPrice}
              onChange={(e) => setProductPrice(e.target.value)}
              placeholder="e.g. 14.70"
              className="w-full px-3.5 py-2.5 min-h-[44px] text-sm font-mono font-bold rounded-xl glass-input tabular-nums"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              data-testid="add-product-submit-btn"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add Product
            </button>
          </div>
        </form>
      </section>

      {/* Master Catalog Lists (3 Columns) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        {/* Fiber Cables */}
        <section className="glass-panel rounded-2xl p-4 sm:p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
            <Cable className="w-4 h-4 text-blue-600" aria-hidden="true" />
            Fiber Cables (৳ / meter)
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Dropdown label: Name (৳Price/m)
          </p>
          <div className="space-y-2.5">
            {catalog.fiberOptions.length === 0 && (
              <p className="text-xs text-slate-400 italic py-2">
                No fiber cables in catalog yet. Add one above.
              </p>
            )}
            {catalog.fiberOptions.map((item) => {
              const isEditing = editingKey === `fiber:${item.id}`;
              return (
                <div
                  key={item.id}
                  className="rounded-xl glass-subpanel p-3 flex flex-col gap-2"
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3 py-2 min-h-[42px] sm:min-h-0 text-sm sm:text-xs rounded-lg glass-input"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          className="w-28 px-3 py-2 min-h-[42px] sm:min-h-0 text-sm sm:text-xs font-mono rounded-lg glass-input tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => saveEdit('fiber', item.id)}
                          className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg bg-emerald-600 text-white cursor-pointer"
                          aria-label="Save changes"
                        >
                          <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingKey(null)}
                          className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg bg-slate-200 text-slate-700 cursor-pointer"
                          aria-label="Cancel editing"
                        >
                          <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 break-words sm:truncate">
                          {item.name}
                        </p>
                        <p className="font-mono text-xs font-semibold text-blue-700 tabular-nums mt-0.5">
                          {formatUnitPrice(item.ratePerMeter)} / meter
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            startEdit('fiber', item.id, item.name, item.ratePerMeter)
                          }
                          aria-label={`Edit ${item.name}`}
                          className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteItem('fiber', item.id, item.name)}
                          aria-label={`Delete ${item.name}`}
                          className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* TJ Boxes */}
        <section className="glass-panel rounded-2xl p-4 sm:p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-600" aria-hidden="true" />
            TJ Boxes / Enclosures (৳ / pc)
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Dropdown label: Name (৳Price)
          </p>
          <div className="space-y-2.5">
            {catalog.tjOptions
              .filter((t) => t.id !== 'none')
              .map((item) => {
                const isEditing = editingKey === `tj:${item.id}`;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl glass-subpanel p-3 flex flex-col gap-2"
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-3 py-2 min-h-[42px] sm:min-h-0 text-sm sm:text-xs rounded-lg glass-input"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            inputMode="decimal"
                            value={editPrice}
                            onChange={(e) => setEditPrice(e.target.value)}
                            className="w-28 px-3 py-2 min-h-[42px] sm:min-h-0 text-sm sm:text-xs font-mono rounded-lg glass-input tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => saveEdit('tj', item.id)}
                            className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg bg-emerald-600 text-white cursor-pointer"
                            aria-label="Save changes"
                          >
                            <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingKey(null)}
                            className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg bg-slate-200 text-slate-700 cursor-pointer"
                            aria-label="Cancel editing"
                          >
                            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 break-words sm:truncate">
                            {item.name}
                          </p>
                          <p className="font-mono text-xs font-semibold text-amber-700 tabular-nums mt-0.5">
                            {formatUnitPrice(item.unitPrice)} / piece
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              startEdit('tj', item.id, item.name, item.unitPrice)
                            }
                            aria-label={`Edit ${item.name}`}
                            className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteItem('tj', item.id, item.name)}
                            aria-label={`Delete ${item.name}`}
                            className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </section>

        {/* Patch Cords */}
        <section className="glass-panel rounded-2xl p-4 sm:p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
            <PlugZap className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            Patch Cords (৳ / pc)
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Dropdown label: Name (৳Price)
          </p>
          <div className="space-y-2.5">
            {catalog.patchCordOptions
              .filter((p) => p.id !== 'none')
              .map((item) => {
                const isEditing = editingKey === `patch:${item.id}`;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl glass-subpanel p-3 flex flex-col gap-2"
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-3 py-2 min-h-[42px] sm:min-h-0 text-sm sm:text-xs rounded-lg glass-input"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            inputMode="decimal"
                            value={editPrice}
                            onChange={(e) => setEditPrice(e.target.value)}
                            className="w-28 px-3 py-2 min-h-[42px] sm:min-h-0 text-sm sm:text-xs font-mono rounded-lg glass-input tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => saveEdit('patch', item.id)}
                            className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg bg-emerald-600 text-white cursor-pointer"
                            aria-label="Save changes"
                          >
                            <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingKey(null)}
                            className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg bg-slate-200 text-slate-700 cursor-pointer"
                            aria-label="Cancel editing"
                          >
                            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 break-words sm:truncate">
                            {item.name}
                          </p>
                          <p className="font-mono text-xs font-semibold text-emerald-700 tabular-nums mt-0.5">
                            {formatUnitPrice(item.unitPrice)} / piece
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              startEdit('patch', item.id, item.name, item.unitPrice)
                            }
                            aria-label={`Edit ${item.name}`}
                            className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteItem('patch', item.id, item.name)}
                            aria-label={`Delete ${item.name}`}
                            className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </section>
      </div>
    </div>
  );
};
