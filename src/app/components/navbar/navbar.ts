import { Component, ElementRef, EventEmitter, HostListener, Input, Output, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AuthUser } from '../../core/models/user.model';

@Component({
  imports: [RouterLink],
  selector: 'app-navbar',
  standalone: true,
  templateUrl: './navbar.html',
})
export class Navbar {
  @Output() wishlistRequested = new EventEmitter<void>();
  @Output() logoutRequested = new EventEmitter<void>();
  @Input() favoriteCount = 0;
  @Input() authenticatedUser: AuthUser | null = null;
  @Input() authStatusMessage: string | null = null;
  private readonly element = inject(ElementRef<HTMLElement>);
  protected readonly mobileMenuOpen = signal(false);
  protected readonly openDropdown = signal<'properties' | 'categories' | 'account' | null>(null);

  @HostListener('document:click', ['$event'])
  protected closeOnOutsideClick(event: MouseEvent): void {
    if (event.target instanceof Node && !this.element.nativeElement.contains(event.target)) {
      this.closeMenu();
    }
  }

  @HostListener('document:keydown.escape')
  protected closeOnEscape(): void {
    this.closeMenu();
  }

  protected toggleDropdown(menu: 'properties' | 'categories' | 'account'): void {
    this.openDropdown.update((current) => (current === menu ? null : menu));
  }

  protected toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  protected closeMenu(): void {
    this.mobileMenuOpen.set(false);
    this.openDropdown.set(null);
  }
}
