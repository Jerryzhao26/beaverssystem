import { SyncProgressBanner } from './components/SyncProgressBanner';
import { EditAccessDialog } from './components/EditAccessDialog';
import { requestEditAccess, isEditAuthorized, isEditActionLabel } from './utils/editAccess';
import { SchedulingView, LessonSelection } from './components/SchedulingView';
import { subscribeStorage, storageFailed } from './utils/storage';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, lazy, Suspense, useSyncExternalStore } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { NavigationHeader } from './components/NavigationHeader';
import { ScoreEntryView } from './components/ScoreEntryView';
import { GistConfigModal } from './components/GistConfigModal';
import { SyncNotificationModal } from './components/SyncNotificationModal';
import { ActiveTab } from './types';

const ScoreQueryView = lazy(() => import('./components/ScoreQueryView').then(module => ({ default: module.ScoreQueryView })));
const RankingsView = lazy(() => import('./components/RankingsView').then(module => ({ default: module.RankingsView })));
const ClassAnalysisView = lazy(() => import('./components/ClassAnalysisView').then(module => ({ default: module.ClassAnalysisView })));
const ManagementView = lazy(() => import('./components/ManagementView').then(module => ({ default: module.ManagementView })));

const MainAppContent: React.FC = () => {
  const hasStorageError = useSyncExternalStore(subscribeStorage, storageFailed, () => false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('scheduling');
  const [lessonSelection, setLessonSelection] = useState<LessonSelection | null>(null);
  const {
    scoreRecords,
    students,
    classes,
    isGistConfigModalOpen,
    closeGistConfigModal,
    syncNotification,
    dismissSyncNotification
  } = useApp();

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-800 flex flex-col font-sans selection:bg-indigo-500 selection:text-white"
      onClickCapture={event => {
        const target = event.target as HTMLElement;
        if (target.closest('[data-edit-auth]')) return;
        const fileInput = target.closest('label')?.querySelector<HTMLInputElement>('input[type="file"]') ||
          (target instanceof HTMLInputElement && target.type === 'file' ? target : null);
        if (fileInput && !isEditAuthorized()) {
          if (!requestEditAccess(() => fileInput.click())) { event.preventDefault(); event.stopPropagation(); }
          return;
        }
        const button = target.closest('button');
        if (!button || button.textContent === '解锁编辑' || button.textContent === '锁定编辑' || isEditAuthorized()) return;
        if (isEditActionLabel(button.textContent || '')) {
          if (!requestEditAccess(() => button.click())) { event.preventDefault(); event.stopPropagation(); }
        }
      }}
      onSubmitCapture={event => {
        const form = event.target as HTMLFormElement;
        if (form.closest('[data-edit-auth]')) return;
        if (!requestEditAccess(() => form.requestSubmit())) { event.preventDefault(); event.stopPropagation(); }
      }}>
      <EditAccessDialog />
      {/* Top Header */}
      <NavigationHeader activeTab={activeTab} setActiveTab={setActiveTab} />
      <SyncProgressBanner />

      {hasStorageError && <div role="alert" className="p-4 bg-rose-100 text-rose-900 text-sm">
        本地保存失败，部分修改可能尚未保存。请保持此页面打开，在数据管理中导出完整 JSON 备份，再检查浏览器存储空间和权限。
        <button type="button" className="underline ml-3" onClick={() => setActiveTab('management')}>前往数据管理</button>
      </div>}
      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <div hidden={activeTab !== 'scheduling'}><SchedulingView onEnterScores={lesson => { setLessonSelection(lesson); setActiveTab('entry'); }} /></div>
        <div hidden={activeTab !== 'entry'}>
          <ScoreEntryView
            lessonSelection={lessonSelection}
            onClearLesson={() => setLessonSelection(null)}
            onNavigateToQuery={() => setActiveTab('query')}
            onNavigateToRanking={() => setActiveTab('rankings')}
          />
        </div>
        <Suspense fallback={<p className="p-6 text-slate-500">正在加载页面…</p>}>
          {activeTab === 'query' && <ScoreQueryView />}
          {activeTab === 'rankings' && <RankingsView />}
          {activeTab === 'analytics' && <ClassAnalysisView />}
          {activeTab === 'management' && <ManagementView />}
        </Suspense>
      </main>

      {/* Global Gist Cloud Synchronization Modal */}
      <GistConfigModal isOpen={isGistConfigModalOpen} onClose={closeGistConfigModal} />

      {/* Global Sync Notification / Details Modal */}
      <SyncNotificationModal
        notification={syncNotification}
        onClose={dismissSyncNotification}
        onNavigateToRecords={() => setActiveTab('query')}
        onNavigateToStudents={() => setActiveTab('management')}
      />

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 px-6 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>比伯斯教务管理系统 · 课表与成绩统一备份 · Gist 云协同</span>
          <span className="font-mono text-[11px]">
            在读学员: {students.filter(s => s.status !== 'suspended').length} 人{students.some(s => s.status === 'suspended') ? ` (休学/结业: ${students.filter(s => s.status === 'suspended').length}人)` : ''} | 班级: {classes.length} 个 | 累计测评档案: {scoreRecords.length} 条
          </span>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainAppContent />
    </AppProvider>
  );
}


