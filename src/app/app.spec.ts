import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideRouter(routes)],
    })
      .compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the EstateHub homepage and demo properties', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain(
      'Discover Your Perfect Property with EstateHub',
    );
    expect(compiled.querySelectorAll('app-property-card').length).toBe(11);
  });

  it('should combine purpose, location, and price filters', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelectorAll('.search-panel__tabs button')[1] as HTMLButtonElement).click();
    const location = compiled.querySelector('[name="location"]') as HTMLInputElement;
    location.value = 'Bangalore';
    location.dispatchEvent(new Event('input', { bubbles: true }));
    const maxPrice = compiled.querySelector('[name="maxPrice"]') as HTMLInputElement;
    maxPrice.value = '150000';
    maxPrice.dispatchEvent(new Event('input', { bubbles: true }));
    (compiled.querySelector('.search-panel') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelectorAll('app-property-card').length).toBe(1);
    expect(compiled.querySelector('app-property-card h3')?.textContent).toContain(
      'The Lightwell Apartment',
    );
  });

  it('should filter the wishlist and show property details through the router', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('.favorite-button') as HTMLButtonElement).click();
    (compiled.querySelector('.nav-wishlist') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelectorAll('app-property-card').length).toBe(1);

    await TestBed.inject(Router).navigateByUrl('/properties/ahmedabad-villa');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(compiled.querySelector('.property-detail h1')?.textContent).toContain(
      'The Courtyard Residence',
    );
    expect(compiled.querySelector('.hero')).toBeNull();
  });

  it('should reject invalid newsletter input and explain demo-only success', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const form = compiled.querySelector('.newsletter-form') as HTMLFormElement;

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(compiled.querySelector('.newsletter-message--error')).toBeTruthy();
    expect(compiled.querySelector('.newsletter-message')?.textContent).not.toContain(
      'Thanks for subscribing',
    );

    const email = compiled.querySelector('#newsletter-email') as HTMLInputElement;
    email.value = 'person@example.com';
    email.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(compiled.querySelector('.newsletter-message')?.textContent).toContain(
      "This demo form doesn't send emails yet.",
    );
  });

  it('should route to reactive registration with required controls', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    await TestBed.inject(Router).navigateByUrl('/register');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('#register-title')?.textContent).toContain('Create your account');
    expect(compiled.querySelector('[formcontrolname="phone"]')).toBeTruthy();
    expect(compiled.querySelector('[formcontrolname="acceptTerms"]')).toBeTruthy();

    (compiled.querySelector('.auth-form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
    expect(compiled.querySelector('.auth-field__error')?.textContent).toContain(
      'Enter your name',
    );
    expect(compiled.querySelectorAll('.auth-field__error').length).toBeGreaterThan(1);
  });

  it('should not show seller, social, or contact actions that are not configured', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.cta-band__actions .button--light-outline')).toBeNull();
    expect(compiled.querySelector('.footer-socials a')).toBeNull();
    expect(compiled.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(compiled.querySelector('a[href^="tel:"]')).toBeNull();
    expect(compiled.querySelector('.nav-icon-link[aria-label="Get in touch"]')).toBeNull();
    expect(compiled.querySelector('.footer-column--contact')?.textContent).toContain(
      'Contact details are not configured in this demo.',
    );
  });

  it('should open the terms details from the registration link', async () => {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/register');
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.auth-link') as HTMLAnchorElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/#terms');
    expect(compiled.querySelector('details#terms')?.hasAttribute('open')).toBe(true);
  });
});
