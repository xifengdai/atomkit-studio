import { Link } from 'react-router-dom';
import { Compass, Home } from 'lucide-react';
import { useT } from '../i18n';

export function NotFoundPage() {
  const t = useT();
  return (
    <div className="not-found-page">
      <span className="not-found-mark">404</span>
      <h1>{t('这个页面不存在')}</h1>
      <p>{t('项目链接可能有误，或者公开应用已经下线。')}</p>
      <div className="not-found-actions">
        <Link className="btn btn-primary" to="/dashboard"><Home size={16} /> {t('返回首页')}</Link>
        <Link className="btn btn-secondary" to="/discover"><Compass size={16} /> {t('浏览发现页')}</Link>
      </div>
    </div>
  );
}
