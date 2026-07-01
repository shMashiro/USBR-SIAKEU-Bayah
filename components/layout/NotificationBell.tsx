'use client';

import { useState, useRef, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import { safeToDate } from '@/lib/utils/date';
import { useRouter } from 'next/navigation';
import { db } from '@/lib/firebase/client';
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  doc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

export interface Notification {
  id: string;
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
  href?: string;
}

/* ------------------------------------------------------------------ */
/*  NotificationBell                                                  */
/* ------------------------------------------------------------------ */

export default function NotificationBell() {
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'notifikasi'),
      where('adminId', 'in', [user.uid, 'all']),
      limit(30)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: data.judul,
            message: data.pesan,
            timestamp: safeToDate(data.createdAt) || new Date(),
            read: data.isRead || false,
            href: data.href || undefined,
          };
        });
        // Sort by timestamp descending client-side to avoid index requirement
        list.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
        setNotifications(list.slice(0, 20));
      },
      (error) => {
        console.error('Error listening to notifications:', error);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = async () => {
    if (!user || notifications.length === 0) return;
    try {
      const batch = writeBatch(db);
      notifications.forEach((n) => {
        if (!n.read) {
          batch.update(doc(db, 'notifikasi', n.id), { isRead: true });
        }
      });
      await batch.commit();
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    }
  };

  const handleNotifClick = async (notif: Notification) => {
    setOpen(false);
    if (!notif.read) {
      try {
        await updateDoc(doc(db, 'notifikasi', notif.id), { isRead: true });
      } catch (err) {
        console.error('Failed to mark notification as read:', err);
      }
    }
    if (notif.href) {
      router.push(notif.href);
    }
  };

  /* Close on outside click */
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  /* Close on Escape */
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    if (open) document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      {/* Bell button */}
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

        {/* Badge */}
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

      {/* Dropdown */}
      {open && (
        <div
          className="
            absolute right-0 top-full mt-2 w-80 rounded-xl bg-white
            shadow-lg ring-1 ring-black/5 animate-scale-in z-50
          "
          role="menu"
          aria-label="Panel notifikasi"
        >
          {/* Header */}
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

          {/* Body */}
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
                    {/* Unread dot */}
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
