'use client';

import { DashboardCategory } from '../types';
import { NotificationCounts } from '../hooks/useNotifications';

interface Props {
  activeCategory: DashboardCategory;
  setActiveCategory: (category: DashboardCategory) => void;
  categories?: DashboardCategory[];
  notificationCounts?: NotificationCounts;
  notificationError?: string;
}

const defaultCategories: DashboardCategory[] = ['Ирц', 'Сургалт', 'Үнэлгээ'];

export default function SideMenu({ activeCategory, setActiveCategory, categories = defaultCategories, notificationCounts = {}, notificationError = '' }: Props) {
  return (
    <div className="xstyle-fa9279ae4c dashboard-category-list">
      {categories.map((category) => {
        const unreadCount = notificationCounts[category] ?? 0;
        const isUnread = unreadCount > 0;
        const isActive = activeCategory === category;
        return (
          <button
            key={category}
            onClick={() => setActiveCategory(category)}
            className="xstyle-8feb46cb2d dashboard-category-button" style={{ "backgroundColor": (isActive ? 'var(--school-accent-active)' : 'var(--school-accent)'), "fontWeight": (isUnread ? 700 : 400), "boxShadow": (isActive ? '0 4px 10px rgba(234, 88, 12, 0.4)' : 'none'), "outline": (isUnread ? '2px solid rgba(220, 38, 38, 0.3)' : 'none'), "transform": (isActive ? 'scale(1.05)' : 'none') }}
          >
            <span>{category === 'Хянах' ? 'ХӨТӨЛБӨР' : category}</span>
            {isUnread && <span className="xstyle-9bf80e980b">{unreadCount}</span>}
          </button>
        );
      })}
      {notificationError && <p role="status" className="xstyle-76a43a964b">{notificationError}</p>}
    </div>
  );
}