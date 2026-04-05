interface StatCardProps {
  title: string;
  value: string | number;
  icon?: React.ReactNode;
  color?: string;
}

export function StatCard({ title, value, icon, color = 'bg-blue-500' }: StatCardProps) {
  return (
    <div className="bg-white rounded-lg shadow p-6 flex items-center space-x-4">
      {icon && (
        <div className={`${color} p-3 rounded-lg text-white`}>
          {icon}
        </div>
      )}
      <div>
        <p className="text-sm text-gray-600">{title}</p>
        <p className="text-2xl font-semibold text-gray-900">{value}</p>
      </div>
    </div>
  );
}
