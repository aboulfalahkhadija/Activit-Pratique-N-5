import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-order-details',
  templateUrl: './order-details.component.html',
  styleUrls: ['./order-details.component.css']
})
export class OrderDetailsComponent implements OnInit {
  orderId: string = '';
  orderDetails: any;

  constructor(private route: ActivatedRoute, private http: HttpClient) {
    this.orderId = this.route.snapshot.params['id'];
  }

  ngOnInit(): void {
    this.http.get('http://localhost:8088/api/orders/' + this.orderId).subscribe({
      next: order => {
        this.orderDetails = order;
      },
      error: err => {
        console.error(err);
      }
    });
  }

  getTotal(orderDetails: any): number {
    let sum = 0;
    if (orderDetails && orderDetails.productItems) {
      for (const pi of orderDetails.productItems) {
        sum = sum + pi.price * pi.quantity;
      }
    }
    return sum;
  }
}
