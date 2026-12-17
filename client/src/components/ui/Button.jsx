import { Link } from 'react-router';
import Spinner from './Spinner.jsx';
import { buttonClasses } from './buttonStyles.js';

/** Button with variants and a loading state that disables it to stop double submits. */
export function Button({
  variant,
  size,
  className,
  isLoading = false,
  disabled,
  type = 'button',
  children,
  ...props
}) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, className })}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading && <Spinner />}
      {children}
    </button>
  );
}

/** A router link styled as a button. */
export function ButtonLink({ variant, size, className, ...props }) {
  return <Link className={buttonClasses({ variant, size, className })} {...props} />;
}
