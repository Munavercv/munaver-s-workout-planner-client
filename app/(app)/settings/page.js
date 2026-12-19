import { TopBar } from '@/components/top-bar';
import { Container } from '@/components/container';
import { SettingsView } from './settings-view';

export const metadata = { title: 'Settings · Planner' };

export default function SettingsPage() {
  return (
    <>
      <TopBar title="Settings" />
      <Container as="main" className="pb-10">
        <SettingsView />
      </Container>
    </>
  );
}
