import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { CreditCardListComponent } from './pages/credit-card-list/credit-card-list.component';
import { InvoicesComponent } from './pages/invoices/invoices.component';

const routes: Routes = [
  { path: '', component: CreditCardListComponent },
  { path: 'invoices', component: InvoicesComponent },
  { path: 'transactions', redirectTo: 'invoices', pathMatch: 'full' },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class CreditCardsRoutingModule {}
