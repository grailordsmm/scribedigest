export function WorkspacePageHeader({ title, actions }: { title: string; actions?: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
    {actions}
  </div>;
}
