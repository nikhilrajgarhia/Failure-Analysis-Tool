import { Upload } from 'lucide-react';

interface FileUploadProps {
  onFileUpload: (files: FileList | null) => void;
  isProcessing: boolean;
}

export function FileUpload({ onFileUpload, isProcessing }: FileUploadProps) {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFileUpload(e.target.files || null);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-gray-300 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors">
      <Upload className="w-12 h-12 text-gray-400 mb-4" />
      <label className="cursor-pointer">
        <span className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors inline-block">
          {isProcessing ? 'Processing...' : 'Upload Excel Files *'}
        </span>
        <input
          type="file"
          multiple
          accept=".xlsx,.xls,.csv"
          onChange={handleFileChange}
          className="hidden"
          disabled={isProcessing}
        />
      </label>
      <p className="text-sm text-gray-500 mt-2">
        Supports .xlsx, .xls, and .csv files
      </p>
    </div>
  );
}
