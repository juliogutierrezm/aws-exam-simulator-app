import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../core/api/api.service';
import { AttemptSessionService } from '../../core/api/attempt-session.service';
import { DataService } from '../../core/services/data.service';
import { SessionActionsService } from '../../core/services/session-actions.service';
import { getPracticeCountLimit, PracticeComponent } from './practice.component';

describe('practice availability limits', () => {
  it('limits selection to the available questions below the backend maximum', () => expect(getPracticeCountLimit(24)).toBe(24));
  it('caps selection at the backend maximum', () => expect(getPracticeCountLimit(180)).toBe(100));
  it('returns zero when no question is available', () => expect(getPracticeCountLimit(0)).toBe(0));
  it('does not allow a negative maximum', () => expect(getPracticeCountLimit(-5)).toBe(0));
});

describe('PracticeComponent count synchronization', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PracticeComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}), routeConfig: { path: 'practice' } } },
        },
        {
          provide: ApiService,
          useValue: {
            getQuestionAvailability: () => of({ totalAvailable: 520, bySelectCount: { 1: 504, 2: 15, 3: 1 } }),
          },
        },
        { provide: AttemptSessionService, useValue: { getInProgressAttempts: () => Promise.resolve([]) } },
        { provide: DataService, useValue: { getServices: () => of([]), getDomains: () => of([]) } },
        { provide: SessionActionsService, useValue: {} },
      ],
    });
  });

  it('writes the loaded initial count to the real range, number input, and summary', async () => {
    const fixture = TestBed.createComponent(PracticeComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();

    const range = fixture.nativeElement.querySelector('input[type="range"]') as HTMLInputElement | null;
    const number = fixture.nativeElement.querySelector('input[type="number"]') as HTMLInputElement | null;
    expect(range?.value).toBe('10');
    expect(number?.value).toBe('10');
    expect(fixture.nativeElement.textContent).toContain('10 preguntas ·');
  });

  it('keeps all three representations synchronized when a filter lowers availability', async () => {
    const fixture = TestBed.createComponent(PracticeComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();

    fixture.componentInstance.setSelectCount(3);
    await fixture.whenStable();

    const range = fixture.nativeElement.querySelector('input[type="range"]') as HTMLInputElement | null;
    const number = fixture.nativeElement.querySelector('input[type="number"]') as HTMLInputElement | null;
    expect(range?.value).toBe('1');
    expect(number?.value).toBe('1');
    expect(fixture.nativeElement.textContent).toContain('1 preguntas ·');
  });
});
