import React, { useEffect, useState } from 'react';
import { useUserPhoto } from '../../hooks/useUserPhoto';
import { getInitials } from '../../utils/userDisplay';
import { cn } from '../../utils/cn';

interface UserAvatarProps {
  userId?: string | null;
  name: string;
  className?: string;
  /** Use the single-photo endpoint for the signed-in user. */
  self?: boolean;
  /** `circle` (default) or `rounded` (12px, for hero identity tiles). */
  shape?: 'circle' | 'rounded';
}

/**
 * Circular portrait with an initials fallback. EnrollPro is the authoritative
 * source; a missing photo or an unreachable media service never renders a
 * broken image or blocks the surrounding UI.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({
  userId,
  name,
  className,
  self = false,
  shape = 'circle',
}) => {
  const photoUrl = useUserPhoto(userId, { self });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photoUrl]);

  const initials = getInitials(name) || '?';

  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden',
        shape === 'rounded' ? 'rounded-xl' : 'rounded-full',
        className,
      )}
    >
      {photoUrl && !failed ? (
        <img
          src={photoUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="leading-none">{initials}</span>
      )}
    </span>
  );
};
