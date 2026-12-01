import PasswordLoginForm from '../components/PasswordLoginForm';
import { SCHOOL_BRAND } from './school-brand';

export default function LoginPage() {
  return (
    <main className="login-page">
      <section className="login-brand" aria-label={SCHOOL_BRAND.name} />
      <section className="login-panel">
        <div className="login-3d-card" aria-label="Багшийн нэвтрэх хэсэг">
          <h1>Нэвтрэх</h1>
          <h2>{SCHOOL_BRAND.name}</h2>
          <PasswordLoginForm />
        </div>
      </section>
    </main>
  );
}