import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject, throwError } from 'rxjs';
import { AttemptCreationUncertainError, AttemptSessionService } from '../../core/api/attempt-session.service';
import { ApiService } from '../../core/api/api.service';
import { DataService } from '../../core/services/data.service';
import { SessionActionsService } from '../../core/services/session-actions.service';
import { PracticeComponent } from './practice.component';

describe('PracticeComponent API create flow', () => {
  let getInProgressAttempts: jasmine.Spy;
  let createAttempt: jasmine.Spy;
  let cancelAttempt: jasmine.Spy;
  let confirmRemoteDiscard: jasmine.Spy;
  let getQuestionAvailability: jasmine.Spy;
  const router = { navigate: jasmine.createSpy().and.resolveTo(true), url: '/practice' };

  beforeEach(() => {
    getInProgressAttempts = jasmine.createSpy().and.resolveTo([]);
    createAttempt = jasmine.createSpy().and.resolveTo({ attemptId: 'a-1' });
    cancelAttempt = jasmine.createSpy().and.resolveTo('CANCELLED');
    confirmRemoteDiscard = jasmine.createSpy().and.resolveTo(true);
    getQuestionAvailability = jasmine.createSpy().and.returnValue(of({ totalAvailable: 180, bySelectCount: { 1: 60, 2: 60, 3: 60 } }));
    router.navigate.calls.reset();
    TestBed.configureTestingModule({
      imports: [PracticeComponent],
      providers: [
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { routeConfig: { path: 'practice' }, queryParamMap: convertToParamMap({}) } } },
        { provide: AttemptSessionService, useValue: { getInProgressAttempts, createAttempt, cancelAttempt, setInitialUiState: jasmine.createSpy() } },
        { provide: SessionActionsService, useValue: { confirmRemoteDiscard } },
        { provide: DataService, useValue: { getServices: () => of([]), getDomains: () => of([]) } },
        { provide: ApiService, useValue: { getQuestionAvailability } },
      ],
    });
  });

  function createComponent(): PracticeComponent {
    const fixture = TestBed.createComponent(PracticeComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('creates one API practice attempt and routes using its server ID', async () => {
    const component = createComponent();
    await component.start();
    expect(getInProgressAttempts).toHaveBeenCalled();
    expect(createAttempt).toHaveBeenCalledOnceWith({
      certificationId: 'SAA-C03', mode: 'PRACTICE', questionCount: 10,
      filters: {},
    });
    expect(router.navigate).toHaveBeenCalledWith(['/practice/session'], { queryParams: { attemptId: 'a-1' } });
  });

  it('does not use a partial or empty catalog page to block creating an attempt', async () => {
    const component = createComponent();
    await component.start();
    expect(createAttempt).toHaveBeenCalledTimes(1);
  });

  it('ignores late availability responses and shares duplicate in-flight filter requests', async () => {
    const oldResult = new Subject<{ totalAvailable: number; bySelectCount: { 1: number; 2: number; 3: number } }>();
    const latestResult = new Subject<{ totalAvailable: number; bySelectCount: { 1: number; 2: number; 3: number } }>();
    getQuestionAvailability.and.returnValues(oldResult, latestResult);
    const fixture = TestBed.createComponent(PracticeComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.setService('amazon-s3');
    component.setService('amazon-s3');
    expect(getQuestionAvailability).toHaveBeenCalledTimes(2);
    latestResult.next({ totalAvailable: 12, bySelectCount: { 1: 4, 2: 4, 3: 4 } });
    oldResult.next({ totalAvailable: 90, bySelectCount: { 1: 30, 2: 30, 3: 30 } });
    await fixture.whenStable();
    expect(component.availability()?.totalAvailable).toBe(12);
  });

  it('shows a communication error separately from a zero availability response', async () => {
    getQuestionAvailability.and.returnValue(throwError(() => new Error('offline')));
    const fixture = TestBed.createComponent(PracticeComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.availabilityError()).toBeTrue();
    expect(fixture.componentInstance.availability()).toBeNull();
  });

  it('sends service, domain and selectCount filters unchanged, including 1, 2 and 3', async () => {
    for (const selectCount of [1, 2, 3] as const) {
      createAttempt.calls.reset();
      const component = createComponent();
      component.serviceId.set('amazon-s3');
      component.domainId.set('secure-architectures');
      component.selectedSelectCount.set(selectCount);
      component.count.set(50);
      await component.start();
      expect(createAttempt).toHaveBeenCalledOnceWith({
        certificationId: 'SAA-C03', mode: 'PRACTICE', questionCount: 50,
        filters: { service: 'amazon-s3', domain: 'secure-architectures', selectCount },
      });
    }
  });

  it('omits unselected filters and sends either selected filter with its contract ID', async () => {
    const cases = [
      { service: 'amazon-s3', domain: undefined, expected: { service: 'amazon-s3' } },
      { service: undefined, domain: 'secure-architectures', expected: { domain: 'secure-architectures' } },
    ];
    for (const filterCase of cases) {
      createAttempt.calls.reset();
      const component = createComponent();
      component.serviceId.set(filterCase.service ?? '');
      component.domainId.set(filterCase.domain ?? '');
      await component.start();
      expect(createAttempt.calls.mostRecent().args[0].filters).toEqual(filterCase.expected);
    }
  });

  it('reports conclusive availability errors separately from communication errors', async () => {
    const component = createComponent();
    createAttempt.and.rejectWith(new HttpErrorResponse({ status: 404, error: { message: 'No questions match the selected criteria' } }));
    await component.start();
    expect(component.startError()).toContain('No hay preguntas');

    createAttempt.and.rejectWith(new HttpErrorResponse({ status: 400, error: { message: 'Only 4 questions match the selected criteria' } }));
    await component.start();
    expect(component.startError()).toContain('No hay suficientes preguntas');

    createAttempt.and.rejectWith(new HttpErrorResponse({ status: 0, error: { message: 'network failure' } }));
    await component.start();
    expect(component.startError()).toContain('comunicar con el servicio');
  });

  it('blocks creation when an active attempt exists', async () => {
    getInProgressAttempts.and.resolveTo([{ attemptId: 'active-1', mode: 'PRACTICE', questionCount: 10 }]);
    const component = createComponent();
    await component.start();
    expect(createAttempt).not.toHaveBeenCalled();
    expect(component.activeAttempts().length).toBe(1);
  });

  it('offers discard from setup and removes the attempt after backend confirmation', async () => {
    const active = { attemptId: 'active-1', mode: 'EXAM', questionCount: 65 };
    getInProgressAttempts.and.resolveTo([active]);
    const component = createComponent();
    await component.loadActiveAttempts();
    await component.discardAttempt(active as any);
    expect(confirmRemoteDiscard).toHaveBeenCalledOnceWith('EXAM');
    expect(cancelAttempt).toHaveBeenCalledOnceWith('active-1');
    expect(component.activeAttempts()).toEqual([]);
  });

  it('does not treat an active-attempt query failure as an empty list or create an attempt', async () => {
    getInProgressAttempts.and.rejectWith(new Error('API unavailable'));
    const component = createComponent();
    await component.start();
    expect(createAttempt).not.toHaveBeenCalled();
    expect(component.startError()).toContain('No fue posible verificar');
  });

  it('verifies server attempts after an uncertain POST before allowing a separate retry', async () => {
    createAttempt.and.rejectWith(new AttemptCreationUncertainError());
    const component = createComponent();
    await component.start();
    expect(component.createUncertain()).toBeTrue();
    expect(createAttempt).toHaveBeenCalledTimes(1);

    await component.start();
    expect(createAttempt).toHaveBeenCalledTimes(1);
    expect(component.createUncertain()).toBeFalse();
    expect(component.startError()).toContain('Presiona de nuevo');
  });
});
