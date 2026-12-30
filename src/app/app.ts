import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { Footer } from './components/footer/footer';
import { Navbar } from './components/navbar/navbar';
import { PropertyCard } from './components/property-card/property-card';
import { DEMO_PROPERTIES } from './data/demo-properties';
import { HomeRoute } from './route-page';
import { AuthService } from './core/services/auth.service';
import { getAuthErrorMessage } from './core/models/user.model';

interface SearchCriteria {
  purpose: 'Buy' | 'Rent';
  category: string;
  location: string;
  minPrice: number | null;
  maxPrice: number | null;
}

@Component({
  imports: [FormsModule, RouterLink, RouterOutlet, Navbar, PropertyCard, Footer],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly slides = [
    {
      title: 'Discover Your Perfect Property with EstateHub',
      subtitle: 'Buy, Rent or Invest in the best properties across India.',
      image:
        'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=2200&q=90',
    },
    {
      title: 'Make room for what matters.',
      subtitle: 'Find thoughtful spaces for every season of life.',
      image:
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=2200&q=90',
    },
    {
      title: 'Your next chapter starts at home.',
      subtitle: 'Explore handpicked homes in the neighbourhoods you love.',
      image:
        'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&w=2200&q=90',
    },
  ];

  protected readonly properties = DEMO_PROPERTIES;
  protected readonly propertyCategories = [
    'Residential',
    'Commercial',
    'Apartments',
    'Villas',
    'Plots',
    'Farm Houses',
  ];
  protected readonly categories = [
    {
      name: 'Residential',
      filter: 'Residential',
      icon: '⌂',
      image:
        'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&w=700&q=85',
    },
    {
      name: 'Commercial',
      filter: 'Commercial',
      icon: '▥',
      image:
        'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=700&q=85',
    },
    {
      name: 'Apartments',
      filter: 'Apartments',
      icon: '▤',
      image:
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=700&q=85',
    },
    {
      name: 'Villas',
      filter: 'Villas',
      icon: '⌂',
      image:
        'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=700&q=85',
    },
    {
      name: 'Plots',
      filter: 'Plots',
      icon: '▧',
      image:
        'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=85',
    },
    {
      name: 'Farm houses',
      filter: 'Farm Houses',
      icon: '♧',
      image:
        'https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?auto=format&fit=crop&w=700&q=85',
    },
  ];
  protected readonly testimonials = [
    {
      name: 'Ananya Shah',
      location: 'Ahmedabad, Gujarat',
      image:
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
      quote:
        'We found a home that feels like us, in a neighbourhood we already loved. The search felt refreshingly simple, and talking directly with the owner made all the difference.',
    },
    {
      name: 'Rohan Mehta',
      location: 'Pune, Maharashtra',
      image:
        'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=80',
      quote:
        'I was moving cities for work and had very little time. The clear listings helped me shortlist the right places and make a decision I feel great about.',
    },
    {
      name: 'Meera Nair',
      location: 'Bangalore, Karnataka',
      image:
        'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=120&q=80',
      quote:
        'The whole process felt more human. I could compare homes at my own pace and finally found a bright little apartment close to everything I love.',
    },
  ];

  protected readonly activeSlide = signal(0);
  protected readonly activeTestimonial = signal(0);
  protected readonly searchPurpose = signal<'Buy' | 'Rent'>('Buy');
  protected readonly favorites = signal<Set<string>>(new Set());
  protected readonly favoritesOnly = signal(false);
  protected readonly showHome = signal(true);
  protected readonly searchError = signal('');
  protected readonly searchSummary = signal('');
  protected newsletterEmail = '';
  protected readonly newsletterMessage = signal('');
  protected searchCategory = '';
  protected searchLocation = '';
  protected searchMinPrice: number | null = null;
  protected searchMaxPrice: number | null = null;
  private readonly appliedCriteria = signal<SearchCriteria | null>(null);

  protected setSearchPurpose(purpose: 'Buy' | 'Rent'): void {
    this.searchPurpose.set(purpose);
    this.favoritesOnly.set(false);
    this.searchCategory = '';
    this.searchLocation = '';
    this.searchMinPrice = null;
    this.searchMaxPrice = null;
    this.appliedCriteria.set(null);
    this.searchSummary.set('');
    this.searchError.set('');
  }

  protected onRouteActivate(route: unknown): void {
    this.showHome.set(route instanceof HomeRoute);
  }

  protected handlePurposeSelected(purpose: 'Buy' | 'Rent'): void {
    this.setSearchPurpose(purpose);
    if (!this.showHome()) void this.router.navigate(['/'], { fragment: 'home' });
  }

  protected showWishlist(): void {
    if (this.auth.user()) {
      void this.router.navigate(['/wishlist']);
      return;
    }
    this.clearSearch();
    this.favoritesOnly.set(true);
    this.searchSummary.set(
      `${this.favorites().size} ${this.favorites().size === 1 ? 'favorite property' : 'favorite properties'}`,
    );
    if (!this.showHome()) void this.router.navigate(['/'], { fragment: 'featured' });
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => {
        this.auth.statusMessage.set(null);
        void this.router.navigateByUrl('/');
      },
      error: (error: unknown) => {
        this.auth.statusMessage.set(
          getAuthErrorMessage(error, 'Could not log out. Please try again.'),
        );
      },
    });
  }

  protected readonly filteredProperties = computed(() => {
    const criteria = this.appliedCriteria();
    const matchesCriteria = (property: (typeof this.properties)[number]): boolean => {
      if (!criteria) return true;

      const locationMatches =
        !criteria.location ||
        `${property.city} ${property.locality}`
          .toLowerCase()
          .includes(criteria.location.toLowerCase());
      const categoryMatches =
        !criteria.category || property.category === criteria.category;
      const minMatches =
        criteria.minPrice === null || property.price >= criteria.minPrice;
      const maxMatches =
        criteria.maxPrice === null || property.price <= criteria.maxPrice;

      return (
        property.purpose === criteria.purpose &&
        categoryMatches &&
        locationMatches &&
        minMatches &&
        maxMatches
      );
    };

    return this.properties.filter(
      (property) =>
        matchesCriteria(property) &&
        (!this.favoritesOnly() || this.favorites().has(property.id)),
    );
  });

  protected previousSlide(): void {
    this.activeSlide.update((slide) => (slide + this.slides.length - 1) % this.slides.length);
  }

  protected nextSlide(): void {
    this.activeSlide.update((slide) => (slide + 1) % this.slides.length);
  }

  protected previousTestimonial(): void {
    this.activeTestimonial.update(
      (index) => (index + this.testimonials.length - 1) % this.testimonials.length,
    );
  }

  protected nextTestimonial(): void {
    this.activeTestimonial.update((index) => (index + 1) % this.testimonials.length);
  }

  protected toggleFavorite(propertyId: string): void {
    this.favorites.update((current) => {
      const updated = new Set(current);
      if (updated.has(propertyId)) updated.delete(propertyId);
      else updated.add(propertyId);
      return updated;
    });
    if (this.favoritesOnly()) {
      const count = this.filteredProperties().length;
      this.searchSummary.set(
        `${count} ${count === 1 ? 'favorite property' : 'favorite properties'}`,
      );
    }
  }

  protected searchProperties(): void {
    this.searchError.set('');
    this.favoritesOnly.set(false);
    if (
      [this.searchMinPrice, this.searchMaxPrice].some(
        (price) => price !== null && (!Number.isFinite(price) || price < 0),
      )
    ) {
      this.searchError.set('Prices must be valid numbers greater than or equal to zero.');
      return;
    }

    if (
      this.searchMinPrice !== null &&
      this.searchMaxPrice !== null &&
      this.searchMinPrice > this.searchMaxPrice
    ) {
      this.searchError.set('Maximum price must be greater than or equal to minimum price.');
      return;
    }

    this.appliedCriteria.set({
      purpose: this.searchPurpose(),
      category: this.searchCategory,
      location: this.searchLocation.trim(),
      minPrice: this.searchMinPrice,
      maxPrice: this.searchMaxPrice,
    });
    this.searchSummary.set(
      `${this.filteredProperties().length} ${this.filteredProperties().length === 1 ? 'home' : 'homes'} matching your search`,
    );
  }

  protected clearSearch(): void {
    this.searchPurpose.set('Buy');
    this.searchCategory = '';
    this.searchLocation = '';
    this.searchMinPrice = null;
    this.searchMaxPrice = null;
    this.searchError.set('');
    this.searchSummary.set('');
    this.appliedCriteria.set(null);
    this.favoritesOnly.set(false);
  }

  protected filterByCategory(category: string): void {
    this.clearSearch();
    this.searchCategory = category;
    this.appliedCriteria.set({
      purpose: 'Buy',
      category,
      location: '',
      minPrice: null,
      maxPrice: null,
    });
    this.searchSummary.set(
      `${this.filteredProperties().length} ${this.filteredProperties().length === 1 ? 'home' : 'homes'} in ${category}`,
    );
    if (!this.showHome()) void this.router.navigate(['/'], { fragment: 'featured' });
  }

  protected categoryCount(category: string): number {
    return this.properties.filter(
      (property) => property.category === category && property.purpose === 'Buy',
    ).length;
  }

  protected categoryCountLabel(category: string): string {
    const count = this.categoryCount(category);
    return `${count} ${count === 1 ? 'property' : 'properties'}`;
  }

  protected subscribeNewsletter(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      this.newsletterMessage.set('');
      return;
    }

    this.newsletterMessage.set(
      `Thanks for subscribing, ${this.newsletterEmail.trim()}! This demo form doesn't send emails yet.`,
    );
  }
}
