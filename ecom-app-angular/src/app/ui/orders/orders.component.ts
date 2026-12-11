import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';

@Component({
  selector: 'app-orders',
  templateUrl: './orders.component.html',
  styleUrls: ['./orders.component.css']
})
export class OrdersComponent implements OnInit {
  public orders: any;

  constructor(private http: HttpClient, private router: Router) { }

  ngOnInit(): void {
    this.http.get('http://localhost:8088/api/orders').subscribe({
      next: orders => {
        this.orders = orders;
      },
      error: err => {
        console.error(err);
      }
    });
  }

  getOrderDetails(o: any): void {
    this.router.navigateByUrl('/order-details/' + o.id);
  }
}
