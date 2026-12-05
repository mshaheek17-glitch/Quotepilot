import React, { useMemo, useRef, useState } from 'react';
import { Check, Pencil, Search, Upload } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Tabs } from '../components/ui/Tabs';
import type { CatalogueItem, ShopMode } from '../types';

export const CataloguePage: React.FC = () => {
  const { catalogue, updateCatalogueItem, importCatalogueCsv } = useAppState();
  const [query, setQuery] = useState('');
  const [modeTab, setModeTab] = useState<'all' | ShopMode>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRate, setEditRate] = useState<number>(0);
  const [editStock, setEditStock] = useState<number>(0);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    return catalogue.filter((item) => {
      if (modeTab !== 'all' && item.mode !== modeTab) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [catalogue, modeTab, query]);

  const startEdit = (item: CatalogueItem) => {
    setEditingId(item.id);
    setEditRate(item.rate);
    setEditStock(item.stock);
  };

  const saveEdit = (id: string) => {
    updateCatalogueItem(id, { rate: editRate, stock: editStock });
    setEditingId(null);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="section-label">Inventory &amp; pricing</p>
          <h1 className="font-display mt-1 text-[32px] leading-[1.13] tracking-[-0.02em] text-white">
            Catalogue &amp; rates
          </h1>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={async (event) => {
            const file = event.currentTarget.files?.[0];
            if (!file) return;
            setIsImporting(true);
            try { await importCatalogueCsv(file); }
            finally {
              setIsImporting(false);
              event.currentTarget.value = '';
            }
          }}
        />
        <Button variant="ghost" size="sm" disabled={isImporting} onClick={() => fileInputRef.current?.click()}>
          <Upload className="h-4 w-4" />
          {isImporting ? 'Importing CSV…' : 'Import from CSV'}
        </Button>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          tabs={[
            { id: 'all', label: 'All items', count: catalogue.length },
            {
              id: 'kirana',
              label: 'Kirana',
              count: catalogue.filter((c) => c.mode === 'kirana').length,
            },
            {
              id: 'print',
              label: 'Print rate card',
              count: catalogue.filter((c) => c.mode === 'print').length,
            },
            {
              id: 'wholesaler',
              label: 'Wholesaler',
              count: catalogue.filter((c) => c.mode === 'wholesaler').length,
            },
          ]}
          activeTab={modeTab}
          onChange={(t) => setModeTab(t as 'all' | ShopMode)}
        />

        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#abaebb]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search SKU, item, category..."
            className="w-full rounded-[8px] border border-[#172540] bg-[#0e111b] py-2 pl-9 pr-3 text-[13px] text-white placeholder:text-[#abaebb]"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-[12px] border border-[#172540] bg-[#0e111b]">
        <table className="w-full border-collapse text-left text-[14px]">
          <thead>
            <tr className="border-b border-[#24375a] bg-[#0d172b] text-[12px] font-medium uppercase tracking-[0.02em] text-[#abaebb]">
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">Unit</th>
              <th className="px-4 py-3 text-right">Rate (₹)</th>
              <th className="px-4 py-3 text-right">GST</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#151e32]">
            {filtered.map((item) => {
              const isEditing = editingId === item.id;
              const isOut = item.stock === 0;
              const isLow = item.stock > 0 && item.stock <= item.lowStockThreshold;

              return (
                <tr key={item.id} className="hover:bg-[#0d172b]/50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">{item.name}</div>
                    <div className="text-[12px] text-[#abaebb]">{item.category}</div>
                  </td>
                  <td className="px-4 py-3 font-mono-code text-[12px] text-[#85a6e9]">
                    {item.sku}
                  </td>
                  <td className="px-4 py-3 text-[#c7c9d1]">{item.unit}</td>
                  <td className="px-4 py-3 text-right font-mono-code tabular-nums text-white">
                    {isEditing ? (
                      <input
                        type="number"
                        step="0.5"
                        value={editRate}
                        onChange={(e) => setEditRate(Number(e.target.value) || 0)}
                        className="w-24 rounded-[6px] border border-[#2862d7] bg-[#0b0c0e] px-2 py-1 text-right text-[13px] text-white"
                      />
                    ) : (
                      `₹${item.rate.toFixed(2)}`
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-code text-[#abaebb]">
                    {item.gstPercent}%
                  </td>
                  <td className="px-4 py-3 text-right">
                    {isEditing ? (
                      <input
                        type="number"
                        value={editStock}
                        onChange={(e) => setEditStock(Number(e.target.value) || 0)}
                        className="w-20 rounded-[6px] border border-[#2862d7] bg-[#0b0c0e] px-2 py-1 text-right font-mono-code text-[13px] text-white"
                      />
                    ) : (
                      <div className="inline-flex items-center gap-2">
                        <span className="font-mono-code tabular-nums text-white">
                          {item.stock}
                        </span>
                        {isOut && <Badge variant="danger">Out of stock</Badge>}
                        {isLow && <Badge variant="warning">Low stock</Badge>}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {isEditing ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => saveEdit(item.id)}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </Button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label={`Edit ${item.name}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#172540] px-3 py-1 text-[12px] text-[#abaebb] hover:border-[#24375a] hover:text-white transition-colors cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
