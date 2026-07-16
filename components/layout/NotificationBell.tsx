'use client';

import { useState, useRef, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import { safeToDate } from '@/lib/utils/date';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';

export interface Notification {
  id: string;
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
  href?: string;
}

export default function NotificationBell() {
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    if (!user) return;

    const fetchNotifications = async () => {
      const { data, error } = await supabase
        .from('notifikasi')
        .select('*')
        .or(`admin_id.eq.${user.id},admin_id.eq.all`)
        .limit(30);

      if (error) {
        console.error('Error fetching notifications:', error);
        return;
      }

      const list = data.map((d: any) => ({
        id: d.id,
        title: d.judul,
        message: d.pesan,
        timestamp: safeToDate(d.created_at) || new Date(),
        read: d.is_read || false,
        href: d.related_id || undefined,
      }));

      list.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
      setNotifications(list.slice(0, 20));
    };

    fetchNotifications();

    // Subscribe to changes
    const channel = supabase
      .channel('notifikasi-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifikasi',
        },
        () => {
          fetchNotifications();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = async () => {
    if (!user || notifications.length === 0) return;
    try {
      const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
      if (unreadIds.length === 0) return;

      const { error } = await supabase
        .from('notifikasi')
        .update({ is_read: true })
        .in('id', unreadIds);

      if (error) throw error;
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    }
  };

  const handleNotifClick = async (notif: Notification) => {
    setOpen(false);
    if (!notif.read) {
      try {
        const { error } = await supabase
          .from('notifikasi')
          .update({ is_read: true })
          .eq('id', notif.id);

        if (error) throw error;
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
        );
      } catch (err) {
        console.error('Failed to mark notification as read:', err);
      }
    }
    if (notif.href) {
      router.push(notif.href);
    }
  };

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    if (open) document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => setOpen((p) => !p)}
        className="
          relative flex h-9 w-9 items-center justify-center rounded-full
          text-gray-500 hover:bg-gray-100 hover:text-gray-700
          transition-colors duration-200
        "
        aria-label={`Notifikasi${unreadCount > 0 ? `, ${unreadCount} belum dibaca` : ''}`}
        aria-haspopup="true"
        aria-expanded={open}
      >
        <Bell size={20} />

        {unreadCount > 0 && (
          <span
            className="
              absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center
              rounded-full bg-danger px-1 text-[10px] font-bold text-white
              ring-2 ring-white
            "
            aria-hidden="true"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="
            absolute right-0 top-full mt-2 w-80 rounded-xl bg-white
            shadow-lg ring-1 ring-black/5 z-50
          "
          role="menu"
          aria-label="Panel notifikasi"
        >
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <h3 className="text-sm font-semibold text-gray-900">Notifikasi</h3>
            <button
              onClick={handleMarkAllRead}
              className="text-xs font-medium text-secondary hover:text-secondary/80 transition-colors disabled:opacity-50 cursor-pointer"
              disabled={unreadCount === 0}
              aria-label="Tandai semua notifikasi sebagai sudah dibaca"
            >
              Tandai semua dibaca
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Bell size={32} className="text-gray-300 mb-2" aria-hidden="true" />
                <p className="text-sm text-muted">Tidak ada notifikasi</p>
              </div>
            ) : (
              <ul role="list">
                {notifications.map((notif) => (
                  <li
                    key={notif.id}
                    className={`
                      flex gap-3 px-4 py-3 border-b border-gray-50 last:border-0
                      cursor-pointer hover:bg-gray-50 transition-colors
                      ${notif.read ? 'opacity-70' : ''}
                    `}
                    role="menuitem"
                    tabIndex={0}
                    onClick={() => handleNotifClick(notif)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleNotifClick(notif);
                      }
                    }}
                  >
                    <div className="mt-1.5 shrink-0">
                      {!notif.read && (
                        <span className="block h-2 w-2 rounded-full bg-secondary" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {notif.title}
                      </p>
                      <p className="text-xs text-muted line-clamp-2">
                        {notif.message}
                      </p>
                      <p className="mt-1 text-[10px] text-muted">
                        {notif.timestamp.toLocaleString('id-ID')}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
