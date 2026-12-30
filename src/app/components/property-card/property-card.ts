import { Component, EventEmitter, Input, Output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Property } from '../../data/property';

@Component({
  selector: 'app-property-card',
  standalone: true,
  imports: [DecimalPipe, RouterLink],
  templateUrl: './property-card.html',
})
export class PropertyCard {
  @Input({ required: true }) property!: Property;
  @Input() isFavorite = false;
  @Output() favoriteToggle = new EventEmitter<string>();
}
