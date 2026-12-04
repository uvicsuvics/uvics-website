import React from 'react';
import Link from 'next/link';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  href?: string;
  /** Dengan `href`: tautan ke situs lain, dibuka di tab baru. */
  external?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  href,
  external = false,
  className = '',
  children,
  ...props
}: ButtonProps) {
  const baseStyles = 'inline-flex items-center justify-center font-medium rounded-lg transition-all duration-250 ease-standard disabled:cursor-not-allowed disabled:opacity-60';
  
  // Varian dark: hanya aktif di dalam wrapper admin bertema gelap; tampilan publik tidak berubah.
  const variants = {
    primary: 'bg-primary text-white hover:bg-primary-600 hover:shadow-primary dark:bg-admin-brand dark:hover:bg-primary-500',
    secondary: 'bg-secondary text-gray-900 hover:bg-[#e6bb00] hover:shadow-md',
    accent: 'bg-accent text-white hover:bg-[#0057db] hover:shadow-accent',
    outline: 'bg-transparent text-primary border-2 border-primary hover:bg-primary-50 dark:text-admin-brand-ink dark:border-admin-brand-ink dark:hover:bg-admin-brand-soft',
    ghost: 'bg-transparent text-gray-700 hover:bg-muted dark:text-admin-ink-soft dark:hover:bg-admin-raised',
    // Aksi berisiko (arsip); teks error di atas putih tetap lolos kontras 4.5:1.
    danger: 'bg-white text-error border-2 border-error/60 hover:bg-error/5 dark:bg-transparent dark:text-admin-danger dark:border-admin-danger/60 dark:hover:bg-admin-danger/10',
  };

  const sizes = {
    sm: 'py-2 px-4 text-sm',
    md: 'py-3 px-6 text-base',
    lg: 'py-4 px-8 text-lg rounded-[10px]',
    xl: 'py-5 px-10 text-xl rounded-xl',
  };

  const combinedStyles = `${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`;

  if (href && external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" aria-label={props['aria-label']} className={combinedStyles}>
        {children}
      </a>
    );
  }

  if (href) {
    return (
      <Link href={href} aria-label={props['aria-label']} className={combinedStyles}>
        {children}
      </Link>
    );
  }

  return (
    <button className={combinedStyles} {...props}>
      {children}
    </button>
  );
}
