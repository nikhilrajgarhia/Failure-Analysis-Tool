import { useState, useMemo, useEffect } from 'react';
import { useOutletContext } from 'react-router';
import * as XLSX from 'xlsx';
import { FileUpload } from './components/FileUpload';
import { StatCard } from './components/StatCard';
import { FailureTable } from './components/FailureTable';
import { AnalysisCharts } from './components/AnalysisCharts';
import { FilterBar } from './components/FilterBar';
import { AlertCircle, TrendingUp, Layers, Activity, Upload, X, Files } from 'lucide-react';
import { RootContextType } from './Root';

export function Dashboard() {
  const {
    datasets,
    activeDatasetId,
    uploadWarning,
    clearUploadWarning,
    setActiveDatasetId,
    removeDataset,
    handleFileUpload,
    isProcessing
  } = useOutletContext<RootContextType>();

  const [filterCategory, setFilterCategory] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('');
  const [filterComponent, setFilterComponent] = useState('');

  useEffect(() => {
    if (!uploadWarning) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      clearUploadWarning();
    }, 5000);

    return () => window.clearTimeout(timeoutId);
  }, [uploadWarning, clearUploadWarning]);

  const activeDataset = useMemo(() => {
    return datasets.find(d => d.id === activeDatasetId) || null;
  }, [datasets, activeDatasetId]);

  const failures = activeDataset ? activeDataset.failures : [];

  const filteredFailures = useMemo(() => {
    return failures.filter(failure => {
      if (filterCategory && failure.category !== filterCategory) return false;
      if (filterSeverity && failure.severity !== filterSeverity) return false;
      if (filterComponent && failure.component !== filterComponent) return false;
      return true;
    });
  }, [failures, filterCategory, filterSeverity, filterComponent]);

  const categories = useMemo(() => {
    return [...new Set(failures.map(f => f.category))];
  }, [failures]);

  const severities = useMemo(() => {
    return [...new Set(failures.map(f => f.severity))];
  }, [failures]);

  const components = useMemo(() => {
    return [...new Set(failures.map(f => f.component))];
  }, [failures]);

  const categoryData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredFailures.forEach(f => {
      counts[f.category] = (counts[f.category] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [filteredFailures]);

  const severityData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredFailures.forEach(f => {
      counts[f.severity] = (counts[f.severity] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [filteredFailures]);

  const trendData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredFailures.forEach(f => {
      counts[f.date] = (counts[f.date] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([date, failures]) => ({ date, failures }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredFailures]);

  const criticalCount = useMemo(() => {
    return filteredFailures.filter(f => f.severity.toLowerCase() === 'critical').length;
  }, [filteredFailures]);

  const handleExport = () => {
    const worksheet = XLSX.utils.json_to_sheet(filteredFailures);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Failures');
    XLSX.writeFile(workbook, `failure-analysis-${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  return (
    <>
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Dashboard
        </h1>
        <p className="text-gray-600">
          Upload and review your test failure data sheets here
        </p>
      </header>

      {uploadWarning && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0" />
              <div>
                <p className="font-semibold">
                  Duplicate sheet upload blocked.
                </p>
                <p className="mt-1">
                  {uploadWarning}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearUploadWarning}
              className="rounded-md p-1 text-amber-700 transition hover:bg-amber-100 hover:text-amber-900"
              aria-label="Dismiss warning"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {datasets.length > 0 && (
        <div className="mb-6 flex flex-wrap items-end gap-2 border-b border-gray-200 pb-2">
          {datasets.map(dataset => (
            <div
              key={dataset.id}
              onClick={() => {
                setActiveDatasetId(dataset.id);
                setFilterCategory('');
                setFilterSeverity('');
                setFilterComponent('');
              }}
              className={`flex items-center cursor-pointer px-4 py-2 rounded-t-lg border-b-2 font-medium text-sm transition-colors ${
                activeDatasetId === dataset.id
                  ? 'border-blue-600 text-blue-600 bg-blue-50'
                  : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-200'
              }`}
            >
              <div className="flex flex-col mr-2">
                <span className="truncate max-w-[150px]">{dataset.filename}</span>
                <span className="text-xs opacity-75">{dataset.date}</span>
              </div>
              <button
                onClick={(e) => removeDataset(dataset.id, e)}
                className="ml-3 text-gray-400 hover:text-red-500 rounded-full p-1"
                aria-label="Remove dataset"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
          
          <label className="cursor-pointer mb-2 ml-2 flex items-center px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors shadow-sm">
            <Upload className="w-4 h-4 mr-2" />
            {isProcessing ? 'Processing...' : 'Add Files *'}
            <input
              type="file"
              multiple
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                handleFileUpload(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
              disabled={isProcessing}
            />
          </label>
        </div>
      )}

      {datasets.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-white rounded-lg shadow-sm border border-gray-200">
          <Files className="w-16 h-16 text-gray-300 mb-4" />
          <h2 className="text-xl font-semibold text-gray-800 mb-2">No datasets uploaded</h2>
          <p className="text-gray-500 mb-6 text-center max-w-md">
            Upload your first Excel or CSV failure analysis sheet to get started. You can upload multiple files later.
          </p>
          <FileUpload onFileUpload={handleFileUpload} isProcessing={isProcessing} />
        </div>
      ) : activeDataset ? (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          
          {/* Dataset Meta Info */}
          <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 flex flex-wrap gap-6 items-center">
            <div className="flex flex-col">
              <span className="text-xs text-gray-500 font-medium uppercase tracking-wider">Execution Date</span>
              <span className="text-sm font-semibold text-gray-900">{activeDataset.date}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-gray-500 font-medium uppercase tracking-wider">BAT_REF_NO</span>
              <span className="text-sm font-semibold text-gray-900">{activeDataset.batRefNo || 'N/A'}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-gray-500 font-medium uppercase tracking-wider">Testpack ID</span>
              <span className="text-sm font-semibold text-gray-900">{activeDataset.testpack || 'N/A'}</span>
            </div>
          </div>

          {/* Stats Overview */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Failures"
              value={filteredFailures.length}
              icon={<AlertCircle className="w-6 h-6" />}
              color="bg-blue-500"
            />
            <StatCard
              title="Critical Failures"
              value={criticalCount}
              icon={<TrendingUp className="w-6 h-6" />}
              color="bg-red-500"
            />
            <StatCard
              title="Categories"
              value={categories.length}
              icon={<Layers className="w-6 h-6" />}
              color="bg-purple-500"
            />
            <StatCard
              title="Components Affected"
              value={components.length}
              icon={<Activity className="w-6 h-6" />}
              color="bg-green-500"
            />
          </div>

          {/* Filters */}
          <FilterBar
            categories={categories}
            severities={severities}
            components={components}
            onCategoryChange={setFilterCategory}
            onSeverityChange={setFilterSeverity}
            onComponentChange={setFilterComponent}
            onExport={handleExport}
          />

          {/* Charts */}
          <AnalysisCharts
            categoryData={categoryData}
            severityData={severityData}
            trendData={trendData}
          />

          {/* Failure Table */}
          <FailureTable failures={filteredFailures} />
        </div>
      ) : null}
    </>
  );
}
