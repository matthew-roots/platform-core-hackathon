import { ReactNode } from "react";

interface PageProps {
  children: ReactNode;
  className?: string;
}

interface PageTitleProps {
  children: ReactNode;
  className?: string;
}

interface PageBodyProps {
  children: ReactNode;
  className?: string;
}

export function Page({ children, className = "" }: PageProps) {
  return <div className={`p-6 ${className}`}>{children}</div>;
}

export function PageTitle({ children, className = "" }: PageTitleProps) {
  return (
    <h1 className={`text-2xl font-bold text-gray-900 mb-4 ${className}`}>
      {children}
    </h1>
  );
}

export function PageBody({ children, className = "" }: PageBodyProps) {
  return <div className={`text-gray-600 ${className}`}>{children}</div>;
}
