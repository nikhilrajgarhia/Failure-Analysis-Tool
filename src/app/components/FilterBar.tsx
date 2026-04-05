import { Filter, Download } from 'lucide-react';

interface FilterBarProps {
  categories: string[];
  severities: string[];
  components: string[];
  onCategoryChange: (category: string) => void;
  onSeverityChange: (severity: string) => void;
  onComponentChange: (component: string) => void;
  onExport: () => void;
}

export function FilterBar({
  categories,
  severities,
  components,
  onCategoryChange,
  onSeverityChange,
  onComponentChange,
  onExport,
}: FilterBarProps) {
  return (
    <div className="bg-white rounded-lg shadow p-4 flex flex-wrap gap-4 items-center">
      <div className="flex items-center gap-2">
        <Filter className="w-5 h-5 text-gray-500" />
        <span className="text-sm font-medium text-gray-700">Filters:</span>
      </div>

      <select
        onChange={(e) => onCategoryChange(e.target.value)}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        <option value="">All Categories</option>
        {categories.map((cat) => (
          <option key={cat} value={cat}>{cat}</option>
        ))}
      </select>

      <select
        onChange={(e) => onSeverityChange(e.target.value)}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        <option value="">All Severities</option>
        {severities.map((sev) => (
          <option key={sev} value={sev}>{sev}</option>
        ))}
      </select>

      <select
        onChange={(e) => onComponentChange(e.target.value)}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        <option value="">All Components</option>
        {components.map((comp) => (
          <option key={comp} value={comp}>{comp}</option>
        ))}
      </select>

      <button
        onClick={onExport}
        className="ml-auto px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
      >
        <Download className="w-4 h-4" />
        Export Report
      </button>
    </div>
  );
}
