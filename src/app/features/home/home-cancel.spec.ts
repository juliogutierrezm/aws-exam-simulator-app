import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../core/api/api.service';
import { AttemptSessionService } from '../../core/api/attempt-session.service';
import { DataService } from '../../core/services/data.service';
import { SessionActionsService } from '../../core/services/session-actions.service';
import { ThemeService } from '../../core/services/theme.service';
import { HomeComponent } from './home.component';

describe('HomeComponent remote attempt discard', () => {
  it('confirms, cancels remotely, and refreshes the visible dashboard', async () => {
    const attempt = { attemptId: 'a-1', mode: 'EXAM', questionCount: 65 } as any;
    const cancelAttempt = jasmine.createSpy().and.resolveTo('CANCELLED');
    const confirmRemoteDiscard = jasmine.createSpy().and.resolveTo(true);
    const getUserStatistics = jasmine.createSpy().and.returnValue(of({ summary: {} }));
    const getInProgressAttempts = jasmine.createSpy().and.resolveTo([]);
    TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        { provide: DataService, useValue: { getServices: () => of([]), getDomains: () => of([]) } },
        { provide: ApiService, useValue: { getUserStatistics } },
        { provide: AttemptSessionService, useValue: { cancelAttempt, getInProgressAttempts } },
        { provide: SessionActionsService, useValue: { confirmRemoteDiscard } },
        { provide: ThemeService, useValue: {} },
      ],
    });
    const component = TestBed.createComponent(HomeComponent).componentInstance;
    await component.discardAttempt(attempt);

    expect(confirmRemoteDiscard).toHaveBeenCalledOnceWith('EXAM');
    expect(cancelAttempt).toHaveBeenCalledOnceWith('a-1');
    expect(getUserStatistics).toHaveBeenCalled();
    expect(getInProgressAttempts).toHaveBeenCalled();
  });
});
